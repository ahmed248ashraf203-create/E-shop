<?php
/**
 * Plugin Name: Rovanda Storefront API
 * Description: Cookie-authenticated customer, profile, and order endpoints for the Rovanda React storefront.
 * Version: 2.0.3
 * Requires PHP: 7.4
 * Text Domain: rovanda-storefront-api
 */

defined( 'ABSPATH' ) || exit;

final class Rovanda_Storefront_API {
	const REST_NS = 'rovanda/v1';
	const RATE_PREFIX = 'rovanda_api_rate_';

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_filter( 'rest_pre_serve_request', array( __CLASS__, 'add_configured_cors_headers' ), 10, 4 );
		add_filter( 'send_auth_cookies', array( __CLASS__, 'send_cross_site_auth_cookies' ), 10, 6 );
		add_filter( 'woocommerce_checkout_fields', array( __CLASS__, 'optional_billing_email' ), 30 );
		add_filter( 'woocommerce_store_api_checkout_fields', array( __CLASS__, 'optional_store_api_email' ), 30 );
		add_filter( 'rest_endpoints', array( __CLASS__, 'optional_store_schema_email' ), 99 );
		add_filter( 'woocommerce_available_payment_gateways', array( __CLASS__, 'store_api_cod_only' ), 30 );
	}

	public static function register_routes() {
		$public = '__return_true';
		$customer = array( __CLASS__, 'is_customer' );
		register_rest_route( self::REST_NS, '/register', array( 'methods' => WP_REST_Server::CREATABLE, 'callback' => array( __CLASS__, 'register_customer' ), 'permission_callback' => $public ) );
		register_rest_route( self::REST_NS, '/login', array( 'methods' => WP_REST_Server::CREATABLE, 'callback' => array( __CLASS__, 'login_customer' ), 'permission_callback' => $public ) );
		register_rest_route( self::REST_NS, '/session', array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'session' ), 'permission_callback' => $public ) );
		register_rest_route( self::REST_NS, '/logout', array( 'methods' => WP_REST_Server::CREATABLE, 'callback' => array( __CLASS__, 'logout_customer' ), 'permission_callback' => $customer ) );
		register_rest_route( self::REST_NS, '/password-reset', array( 'methods' => WP_REST_Server::CREATABLE, 'callback' => array( __CLASS__, 'password_reset' ), 'permission_callback' => $public ) );
		register_rest_route( self::REST_NS, '/reviews', array(
			array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'product_reviews' ), 'permission_callback' => $public, 'args' => array( 'product' => array( 'sanitize_callback' => 'absint' ), 'page' => array( 'default' => 1, 'sanitize_callback' => 'absint' ), 'per_page' => array( 'default' => 10, 'sanitize_callback' => 'absint' ) ) ),
			array( 'methods' => WP_REST_Server::CREATABLE, 'callback' => array( __CLASS__, 'submit_product_review' ), 'permission_callback' => $public ),
		) );
		register_rest_route( self::REST_NS, '/governorates', array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'governorates' ), 'permission_callback' => $public ) );

		// The shorter legacy routes remain for the current storefront until it migrates.
		register_rest_route( self::REST_NS, '/me', array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'current_customer' ), 'permission_callback' => $customer ) );
		register_rest_route( self::REST_NS, '/orders', array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'legacy_orders' ), 'permission_callback' => $customer ) );
		register_rest_route( self::REST_NS, '/claim-order', array( 'methods' => WP_REST_Server::CREATABLE, 'callback' => array( __CLASS__, 'claim_guest_order' ), 'permission_callback' => $customer ) );
		register_rest_route( self::REST_NS, '/guest-order-contact', array( 'methods' => WP_REST_Server::CREATABLE, 'callback' => array( __CLASS__, 'save_guest_order_contact' ), 'permission_callback' => $public ) );

		register_rest_route( self::REST_NS, '/customer', array(
			array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'current_customer' ), 'permission_callback' => $customer ),
			array( 'methods' => WP_REST_Server::EDITABLE, 'callback' => array( __CLASS__, 'update_customer' ), 'permission_callback' => $customer ),
		) );
		register_rest_route( self::REST_NS, '/customer/orders', array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'customer_orders' ), 'permission_callback' => $customer ) );
		register_rest_route( self::REST_NS, '/customer/orders/(?P<id>\d+)', array( 'methods' => WP_REST_Server::READABLE, 'callback' => array( __CLASS__, 'customer_order' ), 'permission_callback' => $customer, 'args' => array( 'id' => array( 'validate_callback' => 'is_numeric', 'sanitize_callback' => 'absint' ) ) ) );
	}

	public static function product_reviews( WP_REST_Request $request ) {
		$product_id = absint( $request->get_param( 'product' ) );
		if ( ! $product_id || 'product' !== get_post_type( $product_id ) ) {
			return self::error( 'rovanda_invalid_product', __( 'A valid product is required.', 'rovanda-storefront-api' ), 400 );
		}
		$page = max( 1, absint( $request->get_param( 'page' ) ) );
		$per_page = min( 100, max( 1, absint( $request->get_param( 'per_page' ) ) ) );
		$total = (int) get_comments( array( 'post_id' => $product_id, 'status' => 'approve', 'type' => 'review', 'count' => true ) );
		$comments = get_comments( array( 'post_id' => $product_id, 'status' => 'approve', 'type' => 'review', 'orderby' => 'comment_date_gmt', 'order' => 'DESC', 'number' => $per_page, 'offset' => ( $page - 1 ) * $per_page ) );
		$reviews = array_map( function ( $comment ) {
			$verified = function_exists( 'wc_review_is_from_verified_owner' ) && wc_review_is_from_verified_owner( $comment->comment_ID );
			$image_ids = array_map( 'absint', (array) get_comment_meta( $comment->comment_ID, 'rovanda_review_images', true ) );
			return array(
				'id' => (string) $comment->comment_ID,
				'name' => (string) get_comment_author( $comment ),
				'rating' => absint( get_comment_meta( $comment->comment_ID, 'rating', true ) ),
				'body' => (string) get_comment_text( $comment ),
				'createdAt' => get_comment_date( 'c', $comment ),
				'verified' => (bool) $verified,
				'images' => self::review_image_data( $image_ids ),
			);
		}, $comments );
		$response = new WP_REST_Response( $reviews );
		$response->header( 'X-WP-Total', (string) $total );
		return $response;
	}

	public static function submit_product_review( WP_REST_Request $request ) {
		if ( self::rate_limited( 'review', 5, HOUR_IN_SECONDS ) ) {
			return self::error( 'rovanda_review_rate_limited', __( 'Please wait before submitting another review.', 'rovanda-storefront-api' ), 429 );
		}
		$product_id = absint( $request->get_param( 'product' ) );
		$name = sanitize_text_field( $request->get_param( 'name' ) );
		$email = sanitize_email( $request->get_param( 'email' ) );
		$body = sanitize_textarea_field( $request->get_param( 'body' ) );
		$rating = absint( $request->get_param( 'rating' ) );
		$files = self::review_upload_files( $request );
		if ( ! $product_id || 'product' !== get_post_type( $product_id ) || ! comments_open( $product_id ) ) {
			return self::error( 'rovanda_review_unavailable', __( 'Reviews are not available for this product.', 'rovanda-storefront-api' ), 400 );
		}
		if ( ! $name || ! is_email( $email ) || strlen( $body ) < 5 || $rating < 1 || $rating > 5 ) {
			return self::error( 'rovanda_review_invalid', __( 'Enter your name, a valid email, a rating, and a review.', 'rovanda-storefront-api' ), 400 );
		}
		if ( is_wp_error( $files ) ) {
			return $files;
		}
		$comment_id = wp_new_comment( wp_slash( array(
			'comment_post_ID' => $product_id,
			'comment_author' => $name,
			'comment_author_email' => $email,
			'comment_content' => $body,
			'comment_type' => 'review',
			'user_id' => get_current_user_id(),
		) ), true );
		if ( is_wp_error( $comment_id ) || ! $comment_id ) {
			return self::error( 'rovanda_review_failed', __( 'The review could not be submitted. Please try again.', 'rovanda-storefront-api' ), 400 );
		}
		update_comment_meta( $comment_id, 'rating', $rating );
		$attachment_ids = array();
		foreach ( array_keys( $files ) as $index ) {
			$key = 'rovanda_review_upload_' . $index;
			$_FILES[ $key ] = $files[ $index ];
			$attachment_id = media_handle_upload( $key, $product_id, array(), array( 'test_form' => false, 'mimes' => array( 'jpg|jpeg|jpe' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp' ) ) );
			unset( $_FILES[ $key ] );
			if ( is_wp_error( $attachment_id ) ) {
				foreach ( $attachment_ids as $saved_id ) { wp_delete_attachment( $saved_id, true ); }
				wp_delete_comment( $comment_id, true );
				return self::error( 'rovanda_review_image_upload_failed', __( 'A review image could not be uploaded.', 'rovanda-storefront-api' ), 400 );
			}
			$attachment_ids[] = absint( $attachment_id );
		}
		if ( $attachment_ids ) { update_comment_meta( $comment_id, 'rovanda_review_images', $attachment_ids ); }
		if ( class_exists( 'WC_Comments' ) && method_exists( 'WC_Comments', 'clear_transients' ) ) {
			WC_Comments::clear_transients( $product_id );
		}
		$comment = get_comment( $comment_id );
		return new WP_REST_Response( array(
			'id' => (string) $comment_id,
			'name' => (string) get_comment_author( $comment ),
			'rating' => $rating,
			'body' => (string) get_comment_text( $comment ),
			'createdAt' => get_comment_date( 'c', $comment ),
			'verified' => false,
			'approved' => '1' === (string) $comment->comment_approved,
			'images' => self::review_image_data( $attachment_ids ),
		), 201 );
	}

	private static function review_upload_files( WP_REST_Request $request ) {
		$uploads = $request->get_file_params();
		if ( empty( $uploads['images'] ) ) { return array(); }
		$input = $uploads['images'];
		$names = is_array( $input['name'] ) ? $input['name'] : array( $input['name'] );
		if ( count( $names ) > 3 ) { return self::error( 'rovanda_review_too_many_images', __( 'A maximum of 3 review images is allowed.', 'rovanda-storefront-api' ), 400 ); }
		$files = array();
		$allowed = array( 'image/jpeg', 'image/png', 'image/webp' );
		foreach ( $names as $index => $name ) {
			$error = is_array( $input['error'] ) ? absint( $input['error'][ $index ] ) : absint( $input['error'] );
			if ( UPLOAD_ERR_NO_FILE === $error ) { continue; }
			$tmp = is_array( $input['tmp_name'] ) ? $input['tmp_name'][ $index ] : $input['tmp_name'];
			$size = is_array( $input['size'] ) ? absint( $input['size'][ $index ] ) : absint( $input['size'] );
			$real_mime = function_exists( 'mime_content_type' ) ? mime_content_type( $tmp ) : '';
			if ( UPLOAD_ERR_OK !== $error || $size > 5 * MB_IN_BYTES || ! in_array( $real_mime, $allowed, true ) || ! @getimagesize( $tmp ) ) {
				return self::error( 'rovanda_review_image_invalid', __( 'Use JPG, PNG, or WebP images up to 5 MB each.', 'rovanda-storefront-api' ), 400 );
			}
			$files[] = array( 'name' => sanitize_file_name( $name ), 'type' => $real_mime, 'tmp_name' => $tmp, 'error' => $error, 'size' => $size );
		}
		if ( $files ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			require_once ABSPATH . 'wp-admin/includes/media.php';
			require_once ABSPATH . 'wp-admin/includes/image.php';
		}
		return $files;
	}

	private static function review_image_data( $attachment_ids ) {
		$images = array();
		foreach ( (array) $attachment_ids as $id ) {
			$url = wp_get_attachment_image_url( absint( $id ), 'full' );
			if ( ! $url ) { continue; }
			$thumb = wp_get_attachment_image_url( absint( $id ), 'thumbnail' );
			$images[] = array( 'id' => absint( $id ), 'url' => (string) $url, 'thumb' => (string) ( $thumb ? $thumb : $url ) );
		}
		return $images;
	}

	private static function error( $code, $message, $status ) {
		return new WP_Error( $code, $message, array( 'status' => absint( $status ) ) );
	}

	private static function woocommerce_ready() {
		return function_exists( 'WC' ) && class_exists( 'WC_Customer' ) && function_exists( 'wc_get_order' );
	}

	private static function require_woocommerce() {
		if ( ! self::woocommerce_ready() ) {
			return self::error( 'rovanda_woocommerce_unavailable', __( 'WooCommerce must be active to use this endpoint.', 'rovanda-storefront-api' ), 503 );
		}
		return true;
	}

	private static function secure_authentication_request() {
		if ( is_ssl() ) {
			return true;
		}
		$host = isset( $_SERVER['HTTP_HOST'] ) ? strtolower( sanitize_text_field( wp_unslash( $_SERVER['HTTP_HOST'] ) ) ) : '';
		if ( 'localhost' === $host || false !== strpos( $host, '.local' ) || 0 === strpos( $host, '127.0.0.1' ) ) {
			return true;
		}
		$site_uses_https = 'https' === wp_parse_url( home_url(), PHP_URL_SCHEME );
		$proxy_uses_https = isset( $_SERVER['HTTP_X_FORWARDED_PROTO'] ) && 'https' === strtolower( sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_FORWARDED_PROTO'] ) ) );
		return $site_uses_https && $proxy_uses_https;
	}

	private static function secure_cookie_request() {
		if ( is_ssl() ) {
			return true;
		}
		$site_uses_https = 'https' === wp_parse_url( home_url(), PHP_URL_SCHEME );
		$proxy_uses_https = isset( $_SERVER['HTTP_X_FORWARDED_PROTO'] ) && 'https' === strtolower( sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_FORWARDED_PROTO'] ) ) );
		return $site_uses_https && $proxy_uses_https;
	}

	private static function authentication_transport_error() {
		if ( self::secure_authentication_request() ) {
			return true;
		}
		return self::error( 'rovanda_https_required', __( 'Secure sign-in requires HTTPS. Use HTTPS on the WordPress site.', 'rovanda-storefront-api' ), 400 );
	}

	private static function rate_limited( $action, $limit, $window ) {
		$address = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : 'unknown';
		$key = self::RATE_PREFIX . hash( 'sha256', $action . '|' . $address );
		$count = absint( get_transient( $key ) );
		if ( $count >= $limit ) {
			return true;
		}
		set_transient( $key, $count + 1, absint( $window ) );
		return false;
	}

	private static function customer_user( $user_id ) {
		$user = get_user_by( 'id', absint( $user_id ) );
		if ( ! $user ) {
			return null;
		}
		return array(
			'id' => absint( $user->ID ),
			'first_name' => (string) get_user_meta( $user->ID, 'first_name', true ),
			'last_name' => (string) get_user_meta( $user->ID, 'last_name', true ),
			'email' => (string) $user->user_email,
		);
	}

	private static function can_use_store_account( $user_id ) {
		$user = get_user_by( 'id', absint( $user_id ) );
		return $user && ( in_array( 'customer', (array) $user->roles, true ) || user_can( $user, 'manage_woocommerce' ) || user_can( $user, 'manage_options' ) );
	}

	public static function is_customer() {
		return is_user_logged_in() && self::can_use_store_account( get_current_user_id() );
	}

	private static function auth_response( $user_id ) {
		wp_set_current_user( absint( $user_id ) );
		$user_id = absint( $user_id );
		$expiration = time() + (int) apply_filters( 'auth_cookie_expiration', 14 * DAY_IN_SECONDS, $user_id, true );
		$token = WP_Session_Tokens::get_instance( $user_id )->create( $expiration );
		wp_set_auth_cookie( $user_id, true, self::secure_cookie_request(), $token );
		// wp_create_nonce() reads the session token from the incoming cookie. This is
		// a login response, so temporarily expose the just-created cookie for nonce
		// creation before the browser has had a chance to store the response cookie.
		$had_cookie = isset( $_COOKIE[ LOGGED_IN_COOKIE ] );
		$previous_cookie = $had_cookie ? $_COOKIE[ LOGGED_IN_COOKIE ] : null;
		$_COOKIE[ LOGGED_IN_COOKIE ] = wp_generate_auth_cookie( $user_id, $expiration, 'logged_in', $token );
		$nonce = wp_create_nonce( 'wp_rest' );
		if ( $had_cookie ) {
			$_COOKIE[ LOGGED_IN_COOKIE ] = $previous_cookie;
		} else {
			unset( $_COOKIE[ LOGGED_IN_COOKIE ] );
		}
		return array(
			'authenticated' => true,
			'nonce' => $nonce,
			'customer' => self::customer_user( $user_id ),
		);
	}

	public static function session() {
		// A fresh tab does not have the in-memory REST nonce yet. Validate the HttpOnly
		// WordPress logged-in cookie directly, then issue a nonce for subsequent requests.
		$user_id = wp_validate_auth_cookie( '', 'logged_in' );
		if ( ! $user_id || ! self::can_use_store_account( $user_id ) ) {
			return array( 'authenticated' => false );
		}
		wp_set_current_user( absint( $user_id ) );
		return array( 'authenticated' => true, 'nonce' => wp_create_nonce( 'wp_rest' ), 'customer' => self::customer_user( $user_id ) );
	}

	private static function valid_password( $password ) {
		if ( strlen( $password ) < 10 || strlen( $password ) > 4096 ) {
			return false;
		}
		$classes = (int) ( (bool) preg_match( '/[a-z]/', $password ) ) + (int) ( (bool) preg_match( '/[A-Z]/', $password ) ) + (int) ( (bool) preg_match( '/[0-9]/', $password ) ) + (int) ( (bool) preg_match( '/[^a-zA-Z0-9]/', $password ) );
		return $classes >= 3;
	}

	public static function register_customer( WP_REST_Request $request ) {
		$transport = self::authentication_transport_error();
		if ( true !== $transport ) {
			return $transport;
		}
		if ( ! self::woocommerce_ready() ) {
			return self::error( 'rovanda_woocommerce_unavailable', __( 'WooCommerce must be active to register a store customer.', 'rovanda-storefront-api' ), 503 );
		}
		if ( self::rate_limited( 'register', 5, HOUR_IN_SECONDS ) ) {
			return self::error( 'rovanda_registration_throttled', __( 'Please wait before trying to create another account.', 'rovanda-storefront-api' ), 429 );
		}
		$email = sanitize_email( $request->get_param( 'email' ) );
		$password = (string) $request->get_param( 'password' );
		$first_name = sanitize_text_field( $request->get_param( 'first_name' ) );
		$last_name = sanitize_text_field( $request->get_param( 'last_name' ) );
		if ( ! $first_name || ! $last_name || ! is_email( $email ) || ! self::valid_password( $password ) ) {
			return self::error( 'rovanda_invalid_registration', __( 'Enter first and last name, a valid email, and a strong password of at least 10 characters.', 'rovanda-storefront-api' ), 400 );
		}
		if ( email_exists( $email ) ) {
			return self::error( 'rovanda_email_exists', __( 'An account already uses this email. Sign in instead.', 'rovanda-storefront-api' ), 409 );
		}
		$parts = explode( '@', $email );
		$username = sanitize_user( $parts[0], true );
		$username = $username ? $username : 'rovanda-customer';
		$base_username = $username;
		$suffix = 1;
		while ( username_exists( $username ) ) {
			$username = $base_username . '-' . $suffix;
			++$suffix;
		}
		// WooCommerce expects (email, username, password, user data).
		$user_id = wc_create_new_customer( $email, $username, $password, array(
			'first_name' => $first_name,
			'last_name' => $last_name,
			'display_name' => trim( $first_name . ' ' . $last_name ),
		) );
		if ( is_wp_error( $user_id ) ) {
			return $user_id;
		}
		return self::auth_response( $user_id );
	}

	public static function login_customer( WP_REST_Request $request ) {
		$transport = self::authentication_transport_error();
		if ( true !== $transport ) {
			return $transport;
		}
		if ( self::rate_limited( 'login', 10, 15 * MINUTE_IN_SECONDS ) ) {
			return self::error( 'rovanda_login_throttled', __( 'Too many sign-in attempts. Please wait and try again.', 'rovanda-storefront-api' ), 429 );
		}
		$email = sanitize_email( $request->get_param( 'email' ) );
		$password = (string) $request->get_param( 'password' );
		$user = is_email( $email ) ? get_user_by( 'email', $email ) : false;
		if ( ! $user || ! wp_check_password( $password, $user->user_pass, $user->ID ) || ! self::can_use_store_account( $user->ID ) ) {
			return self::error( 'rovanda_login_failed', __( 'Email or password is incorrect.', 'rovanda-storefront-api' ), 401 );
		}
		return self::auth_response( $user->ID );
	}

	public static function logout_customer() {
		wp_logout();
		return array( 'logged_out' => true );
	}

	public static function password_reset( WP_REST_Request $request ) {
		if ( self::rate_limited( 'password_reset', 5, HOUR_IN_SECONDS ) ) {
			return array( 'message' => __( 'If an account uses that email, a password reset link has been sent.', 'rovanda-storefront-api' ) );
		}
		$email = sanitize_email( $request->get_param( 'email' ) );
		$user = is_email( $email ) ? get_user_by( 'email', $email ) : false;
		if ( $user ) {
			retrieve_password( $user->user_login );
		}
		return array( 'message' => __( 'If an account uses that email, a password reset link has been sent.', 'rovanda-storefront-api' ) );
	}

	public static function current_customer() {
		$ready = self::require_woocommerce();
		if ( true !== $ready ) {
			return $ready;
		}
		$user_id = get_current_user_id();
		$customer = new WC_Customer( $user_id );
		return array(
			'customer' => self::customer_user( $user_id ),
			'addresses' => array(
				'billing' => array(
					'phone' => $customer->get_billing_phone(),
					'address_1' => $customer->get_billing_address_1(),
					'address_2' => $customer->get_billing_address_2(),
					'city' => $customer->get_billing_city(),
					'state' => $customer->get_billing_state(),
					'postcode' => $customer->get_billing_postcode(),
					'country' => $customer->get_billing_country(),
				),
				'shipping' => array(
					'address_1' => $customer->get_shipping_address_1(),
					'address_2' => $customer->get_shipping_address_2(),
					'city' => $customer->get_shipping_city(),
					'state' => $customer->get_shipping_state(),
					'postcode' => $customer->get_shipping_postcode(),
					'country' => $customer->get_shipping_country(),
				),
			),
		);
	}

	public static function update_customer( WP_REST_Request $request ) {
		$ready = self::require_woocommerce();
		if ( true !== $ready ) {
			return $ready;
		}
		$user_id = get_current_user_id();
		$user_data = array( 'ID' => $user_id );
		foreach ( array( 'first_name', 'last_name' ) as $key ) {
			if ( null !== $request->get_param( $key ) ) {
				$user_data[ $key ] = sanitize_text_field( $request->get_param( $key ) );
			}
		}
		if ( null !== $request->get_param( 'email' ) ) {
			$email = sanitize_email( $request->get_param( 'email' ) );
			$owner = is_email( $email ) ? email_exists( $email ) : false;
			if ( ! is_email( $email ) || ( $owner && (int) $owner !== $user_id ) ) {
				return self::error( 'rovanda_invalid_email', __( 'Enter a valid email that is not already in use.', 'rovanda-storefront-api' ), 400 );
			}
			$user_data['user_email'] = $email;
		}
		$updated = wp_update_user( $user_data );
		if ( is_wp_error( $updated ) ) {
			return $updated;
		}
		$customer = new WC_Customer( $user_id );
		$billing_fields = array(
			'phone' => 'billing_phone', 'address_1' => 'billing_address_1', 'address_2' => 'billing_address_2',
			'city' => 'billing_city', 'state' => 'billing_state', 'postcode' => 'billing_postcode', 'country' => 'billing_country',
		);
		$shipping_fields = array(
			'address_1' => 'shipping_address_1', 'address_2' => 'shipping_address_2', 'city' => 'shipping_city',
			'state' => 'shipping_state', 'postcode' => 'shipping_postcode', 'country' => 'shipping_country',
		);
		foreach ( $billing_fields as $field => $setter ) {
			$key = 'billing_' . $field;
			if ( null !== $request->get_param( $key ) ) {
				$customer->{'set_' . $setter}( sanitize_text_field( $request->get_param( $key ) ) );
			}
		}
		foreach ( $shipping_fields as $field => $setter ) {
			$key = 'shipping_' . $field;
			if ( null !== $request->get_param( $key ) ) {
				$customer->{'set_' . $setter}( sanitize_text_field( $request->get_param( $key ) ) );
			}
		}
		$customer->save();
		return self::current_customer();
	}

	public static function governorates() {
		$ready = self::require_woocommerce();
		if ( true !== $ready ) {
			return $ready;
		}
		$states = WC()->countries ? WC()->countries->get_states( 'EG' ) : array();
		$result = array();
		foreach ( (array) $states as $code => $name ) {
			$result[] = array( 'code' => (string) $code, 'name' => (string) $name );
		}
		return $result;
	}

	public static function legacy_orders() {
		$orders = self::query_customer_orders( 1, 50 );
		if ( is_wp_error( $orders ) ) {
			return $orders;
		}
		return $orders['orders'];
	}

	public static function customer_orders( WP_REST_Request $request ) {
		$page = max( 1, absint( $request->get_param( 'page' ) ?: 1 ) );
		$per_page = min( 50, max( 1, absint( $request->get_param( 'per_page' ) ?: 10 ) ) );
		return self::query_customer_orders( $page, $per_page );
	}

	private static function query_customer_orders( $page, $per_page ) {
		$ready = self::require_woocommerce();
		if ( true !== $ready ) {
			return $ready;
		}
		$result = wc_get_orders( array(
			'customer_id' => get_current_user_id(),
			'limit' => absint( $per_page ),
			'paged' => absint( $page ),
			'orderby' => 'date',
			'order' => 'DESC',
			'paginate' => true,
		) );
		$orders = is_object( $result ) && isset( $result->orders ) ? $result->orders : (array) $result;
		$total = is_object( $result ) && isset( $result->total ) ? absint( $result->total ) : count( $orders );
		$total_pages = is_object( $result ) && isset( $result->max_num_pages ) ? absint( $result->max_num_pages ) : ( $total ? (int) ceil( $total / $per_page ) : 0 );
		return array(
			'orders' => array_map( array( __CLASS__, 'serialize_order' ), $orders ),
			'pagination' => array( 'page' => absint( $page ), 'per_page' => absint( $per_page ), 'total' => $total, 'total_pages' => $total_pages ),
		);
	}

	public static function customer_order( WP_REST_Request $request ) {
		$ready = self::require_woocommerce();
		if ( true !== $ready ) {
			return $ready;
		}
		$order = wc_get_order( absint( $request['id'] ) );
		if ( ! $order || (int) $order->get_customer_id() !== get_current_user_id() ) {
			return self::error( 'rovanda_order_not_found', __( 'Order not found.', 'rovanda-storefront-api' ), 404 );
		}
		return self::serialize_order( $order );
	}

	public static function serialize_order( $order ) {
		$items = array();
		foreach ( $order->get_items() as $item ) {
			$product = $item->get_product();
			$options = array();
			foreach ( $item->get_formatted_meta_data( '_', true ) as $meta ) {
				$options[] = array(
					'name' => wc_clean( $meta->display_key ),
					'value' => wc_clean( wp_strip_all_tags( $meta->display_value ) ),
				);
			}
			$items[] = array(
				'name' => $item->get_name(),
				'quantity' => absint( $item->get_quantity() ),
				'total' => (string) $item->get_total(),
				'image' => $product ? (string) wp_get_attachment_image_url( $product->get_image_id(), 'woocommerce_thumbnail' ) : '',
				'options' => $options,
			);
		}
		$date = $order->get_date_created();
		$shipping_items = $order->get_items( 'shipping' );
		$shipping_item = $shipping_items ? reset( $shipping_items ) : false;
		return array(
			'id' => absint( $order->get_id() ),
			'number' => (string) $order->get_order_number(),
			'status' => (string) $order->get_status(),
			'date' => $date ? $date->date( DATE_ATOM ) : '',
			'total' => (string) $order->get_total(),
			'currency' => (string) $order->get_currency(),
			'shipping_total' => (string) $order->get_shipping_total(),
			'shipping_method_title' => $shipping_item ? (string) $shipping_item->get_name() : '',
			'shipping_state' => (string) $order->get_shipping_state(),
			'payment_method_title' => (string) $order->get_payment_method_title(),
			'items' => $items,
		);
	}

	public static function claim_guest_order( WP_REST_Request $request ) {
		$ready = self::require_woocommerce();
		if ( true !== $ready ) {
			return $ready;
		}
		$order = wc_get_order( absint( $request->get_param( 'order_id' ) ) );
		$key = sanitize_text_field( $request->get_param( 'order_key' ) );
		$phone = preg_replace( '/[^0-9+]/', '', (string) $request->get_param( 'phone' ) );
		if ( ! $order || $order->get_customer_id() || ! $key || ! hash_equals( (string) $order->get_order_key(), $key ) ) {
			return self::error( 'rovanda_order_not_claimable', __( 'This order could not be linked to your account.', 'rovanda-storefront-api' ), 404 );
		}
		$user = get_user_by( 'id', get_current_user_id() );
		$email_matches = $user && $order->get_billing_email() && strtolower( $user->user_email ) === strtolower( $order->get_billing_email() );
		$phone_matches = $phone && $order->get_billing_phone() && hash_equals( preg_replace( '/[^0-9+]/', '', $order->get_billing_phone() ), $phone );
		if ( ! $email_matches && ! $phone_matches ) {
			return self::error( 'rovanda_order_contact_mismatch', __( 'Use the email or phone number from the order.', 'rovanda-storefront-api' ), 403 );
		}
		$order->set_customer_id( get_current_user_id() );
		$order->save();
		return array( 'order' => self::serialize_order( $order ) );
	}

	public static function save_guest_order_contact( WP_REST_Request $request ) {
		$ready = self::require_woocommerce();
		if ( true !== $ready ) {
			return $ready;
		}
		if ( self::rate_limited( 'guest_order_contact', 20, HOUR_IN_SECONDS ) ) {
			return self::error( 'rovanda_contact_throttled', __( 'Please wait before updating an order contact.', 'rovanda-storefront-api' ), 429 );
		}
		$order = wc_get_order( absint( $request->get_param( 'order_id' ) ) );
		$key = sanitize_text_field( $request->get_param( 'order_key' ) );
		$phone = sanitize_text_field( $request->get_param( 'phone' ) );
		if ( ! $order || ! $key || ! hash_equals( (string) $order->get_order_key(), $key ) || ! preg_match( '/^[0-9+() .-]{7,30}$/', $phone ) ) {
			return self::error( 'rovanda_order_contact_invalid', __( 'Unable to save the contact number.', 'rovanda-storefront-api' ), 400 );
		}
		$order->update_meta_data( '_billing_phone_secondary', $phone );
		$order->save();
		return array( 'saved' => true );
	}

	public static function optional_billing_email( $fields ) {
		if ( isset( $fields['billing']['billing_email'] ) ) {
			$fields['billing']['billing_email']['required'] = false;
		}
		return $fields;
	}

	public static function optional_store_api_email( $fields ) {
		if ( isset( $fields['billing']['billing_email'] ) ) {
			$fields['billing']['billing_email']['required'] = false;
		}
		return $fields;
	}

	public static function store_api_cod_only( $gateways ) {
		$method = isset( $_SERVER['REQUEST_METHOD'] ) ? strtoupper( sanitize_text_field( wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) ) : '';
		$uri = isset( $_SERVER['REQUEST_URI'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '';
		if ( 'POST' !== $method || false === strpos( $uri, '/wc/store/v1/' ) ) {
			return $gateways;
		}
		return isset( $gateways['cod'] ) ? array( 'cod' => $gateways['cod'] ) : array();
	}

	public static function optional_store_schema_email( $endpoints ) {
		$route = '/wc/store/v1/checkout';
		if ( empty( $endpoints[ $route ] ) ) {
			return $endpoints;
		}
		foreach ( $endpoints[ $route ] as &$endpoint ) {
			if ( empty( $endpoint['args']['billing_address']['required'] ) || ! is_array( $endpoint['args']['billing_address']['required'] ) ) {
				continue;
			}
			$endpoint['args']['billing_address']['required'] = array_values( array_diff( $endpoint['args']['billing_address']['required'], array( 'email' ) ) );
		}
		unset( $endpoint );
		return $endpoints;
	}

	private static function normalize_origin( $origin ) {
		$parts = wp_parse_url( trim( (string) $origin ) );
		if ( empty( $parts['scheme'] ) || empty( $parts['host'] ) || ! in_array( strtolower( $parts['scheme'] ), array( 'http', 'https' ), true ) || isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['query'] ) || isset( $parts['fragment'] ) || ( isset( $parts['path'] ) && '/' !== $parts['path'] ) ) {
			return '';
		}
		return strtolower( $parts['scheme'] ) . '://' . strtolower( $parts['host'] ) . ( isset( $parts['port'] ) ? ':' . absint( $parts['port'] ) : '' );
	}

	private static function configured_frontend_origins() {
		$origins = defined( 'ROVANDA_FRONTEND_ORIGIN' ) ? ROVANDA_FRONTEND_ORIGIN : '';
		$origins = apply_filters( 'rovanda_storefront_frontend_origin', $origins );
		$origins = is_array( $origins ) ? $origins : explode( ',', (string) $origins );
		$normalized = array();
		foreach ( $origins as $origin ) {
			$origin = self::normalize_origin( $origin );
			if ( $origin ) {
				$normalized[] = $origin;
			}
		}
		return array_values( array_unique( $normalized ) );
	}

	private static function request_origin_is_configured() {
		$origin = isset( $_SERVER['HTTP_ORIGIN'] ) ? wp_unslash( $_SERVER['HTTP_ORIGIN'] ) : '';
		$origin = self::normalize_origin( $origin );
		return $origin && in_array( $origin, self::configured_frontend_origins(), true );
	}

	private static function set_cross_site_auth_cookie( $name, $value, $expires, $path ) {
		$options = array(
			'expires' => absint( $expires ),
			'path' => (string) $path,
			'secure' => true,
			'httponly' => true,
			'samesite' => 'None',
		);
		if ( defined( 'COOKIE_DOMAIN' ) && COOKIE_DOMAIN ) {
			$options['domain'] = COOKIE_DOMAIN;
		}
		return setcookie( $name, $value, $options );
	}

	public static function send_cross_site_auth_cookies( $send, $expire, $expiration, $user_id, $scheme, $token ) {
		if ( ! $send || ! $user_id || ! $token || ! self::request_origin_is_configured() || ! self::secure_cookie_request() ) {
			return $send;
		}
		$auth_cookie_name = 'secure_auth' === $scheme ? SECURE_AUTH_COOKIE : AUTH_COOKIE;
		$auth_cookie = wp_generate_auth_cookie( $user_id, $expiration, $scheme, $token );
		$logged_in_cookie = wp_generate_auth_cookie( $user_id, $expiration, 'logged_in', $token );
		self::set_cross_site_auth_cookie( $auth_cookie_name, $auth_cookie, $expire, PLUGINS_COOKIE_PATH );
		self::set_cross_site_auth_cookie( $auth_cookie_name, $auth_cookie, $expire, ADMIN_COOKIE_PATH );
		self::set_cross_site_auth_cookie( LOGGED_IN_COOKIE, $logged_in_cookie, $expire, COOKIEPATH );
		if ( COOKIEPATH !== SITECOOKIEPATH ) {
			self::set_cross_site_auth_cookie( LOGGED_IN_COOKIE, $logged_in_cookie, $expire, SITECOOKIEPATH );
		}
		return false;
	}

	public static function add_configured_cors_headers( $served, $result, $request, $server ) {
		$route = $request->get_route();
		if ( 0 !== strpos( $route, '/' . self::REST_NS . '/' ) && 0 !== strpos( $route, '/wc/store/v1/' ) ) {
			return $served;
		}
		$origin = self::normalize_origin( $request->get_header( 'origin' ) );
		if ( ! $origin || ! in_array( $origin, self::configured_frontend_origins(), true ) ) {
			return $served;
		}
		header( 'Access-Control-Allow-Origin: ' . $origin );
		header( 'Access-Control-Allow-Credentials: true' );
		header( 'Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS' );
		header( 'Access-Control-Allow-Headers: Content-Type, X-WP-Nonce, Nonce, Cart-Token' );
		header( 'Access-Control-Expose-Headers: X-WP-Nonce, Nonce, Cart-Token, X-WP-Total' );
		header( 'Vary: Origin', false );
		return $served;
	}
}

Rovanda_Storefront_API::init();
