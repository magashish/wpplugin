<?php
/**
 * Plugin Name: Genio Cube
 * Description: Drops the Genio Rubik's Cube animation into any page via the [genio_cube] shortcode, with controls for size, position, solve speed, scramble depth and background.
 * Version: 1.0.0
 * Author: (developer name)
 * Text Domain: genio-cube
 *
 * -----------------------------------------------------------------------------
 * ASSUMPTIONS MADE (please confirm against the developer brief, section 6):
 *   1. SINGLE CUBE PER PAGE. The underlying script uses global functions/IDs,
 *      so as agreed in the brief this build supports one cube per page. If the
 *      shortcode is used a second time on the same page, the plugin renders a
 *      visible notice instead of a second (broken) cube. See render_shortcode().
 *   2. GSAP 2.1.3 (TweenMax) is kept, not modernised to GSAP 3.
 *   3. SHORTCODE ONLY for this build (no Gutenberg block yet). The shortcode
 *      attributes below are the full control surface; a block could wrap this
 *      same render function later without much extra work.
 *   4. BACKGROUND is exposed as a setting (solid / transparent), defaulting to
 *      the original solid translucent look.
 *   5. SCRAMBLE and SOLVE COMPLEXITY are a single combined control ("scramble"),
 *      as recommended in the brief, since they are the same lever in this cube.
 * -----------------------------------------------------------------------------
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit; // No direct access.
}

define( 'GENIO_CUBE_VERSION', '1.0.0' );
define( 'GENIO_CUBE_URL', plugin_dir_url( __FILE__ ) );
define( 'GENIO_CUBE_PATH', plugin_dir_path( __FILE__ ) );

class Genio_Cube_Plugin {

	/** Tracks whether the shortcode has already rendered once on this page load. */
	private static $rendered = false;

	/** The six faces, in the same order/labels used throughout the plugin and JS. */
	const FACES = array(
		'top'    => array( 'label' => 'Top',    'colour' => '#f5b700', 'default_link' => '/service-one' ),
		'back'   => array( 'label' => 'Back',    'colour' => '#e8602c', 'default_link' => '/service-two' ),
		'right'  => array( 'label' => 'Right',   'colour' => '#2ea86a', 'default_link' => '/service-three' ),
		'front'  => array( 'label' => 'Front',   'colour' => '#d7263d', 'default_link' => '/service-four' ),
		'left'   => array( 'label' => 'Left',    'colour' => '#1f6fb2', 'default_link' => '/service-five' ),
		'bottom' => array( 'label' => 'Bottom',  'colour' => '#7a4fbf', 'default_link' => '/service-six' ),
	);

	const OPTION_KEY = 'genio_cube_face_settings';

	public function __construct() {
		add_shortcode( 'genio_cube', array( $this, 'render_shortcode' ) );
		add_action( 'admin_menu', array( $this, 'add_settings_page' ) );
		add_action( 'admin_init', array( $this, 'register_settings' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_admin_assets' ) );
	}

	/* =====================================================================
	 * ADMIN SETTINGS PAGE
	 * Settings -> Genio Cube. Explains the shortcode, and lets an editor set
	 * the six face links and upload the six face logos without touching code.
	 * ===================================================================== */

	public function add_settings_page() {
		add_options_page(
			'Genio Cube',
			'Genio Cube',
			'manage_options',
			'genio-cube-settings',
			array( $this, 'render_settings_page' )
		);
	}

	public function register_settings() {
		register_setting( 'genio_cube_settings_group', self::OPTION_KEY, array( $this, 'sanitize_settings' ) );
	}

	/** Cleans up whatever comes back from the settings form before it is saved. */
	public function sanitize_settings( $input ) {
		$clean = array();
		foreach ( self::FACES as $face => $meta ) {
			$clean[ "link_{$face}" ] = isset( $input[ "link_{$face}" ] ) ? esc_url_raw( trim( $input[ "link_{$face}" ] ) ) : '';
			$clean[ "logo_{$face}" ] = isset( $input[ "logo_{$face}" ] ) ? esc_url_raw( trim( $input[ "logo_{$face}" ] ) ) : '';
		}
		return $clean;
	}

	/** Only loads the media uploader and our small admin script on our own settings page. */
	public function enqueue_admin_assets( $hook ) {
		if ( 'settings_page_genio-cube-settings' !== $hook ) {
			return;
		}
		wp_enqueue_media();
		wp_enqueue_script(
			'genio-cube-admin',
			GENIO_CUBE_URL . 'assets/js/genio-cube-admin.js',
			array( 'jquery' ),
			GENIO_CUBE_VERSION,
			true
		);
	}

	public function render_settings_page() {
		$saved = get_option( self::OPTION_KEY, array() );
		?>
		<div class="wrap">
			<h1>Genio Cube</h1>

			<h2>Using the shortcode</h2>
			<p>Add the cube to any page or post with:</p>
			<p><code>[genio_cube size="medium" align="center" solve_speed="normal" scramble="10" background="solid"]</code></p>
			<table class="widefat striped" style="max-width:800px;">
				<thead>
					<tr><th>Attribute</th><th>Values</th><th>Default</th><th>What it does</th></tr>
				</thead>
				<tbody>
					<tr><td><code>size</code></td><td>small / medium / large</td><td>medium</td><td>How large the cube renders.</td></tr>
					<tr><td><code>align</code></td><td>left / center / right</td><td>center</td><td>Where the cube sits in the content column.</td></tr>
					<tr><td><code>solve_speed</code></td><td>slow / normal / fast</td><td>normal</td><td>How quickly the cube solves once visible.</td></tr>
					<tr><td><code>scramble</code></td><td>a number, 2\u201360</td><td>10</td><td>How messed up the cube looks at the start, and how long the solve takes (the same lever drives both).</td></tr>
					<tr><td><code>background</code></td><td>solid / transparent</td><td>solid</td><td>Whether the cube's stage keeps its translucent backing or sits transparent on the page.</td></tr>
				</tbody>
			</table>
			<p class="description">Note: only one cube is supported per page. A second shortcode on the same page will show a short notice instead of a broken second cube.</p>

			<hr>

			<h2>Face links &amp; logos</h2>
			<p>Set where each solved face sends visitors, and upload the logo that appears on it once that face is solved. Leave a field blank to use the default placeholder.</p>

			<form method="post" action="options.php">
				<?php settings_fields( 'genio_cube_settings_group' ); ?>
				<table class="widefat striped" style="max-width:900px;">
					<thead>
						<tr><th style="width:90px;">Face</th><th>Link URL</th><th>Logo</th></tr>
					</thead>
					<tbody>
					<?php foreach ( self::FACES as $face => $meta ) :
						$link_val = isset( $saved[ "link_{$face}" ] ) ? $saved[ "link_{$face}" ] : '';
						$logo_val = isset( $saved[ "logo_{$face}" ] ) ? $saved[ "logo_{$face}" ] : '';
					?>
						<tr>
							<td>
								<span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:<?php echo esc_attr( $meta['colour'] ); ?>;margin-right:6px;vertical-align:middle;"></span>
								<?php echo esc_html( $meta['label'] ); ?>
							</td>
							<td>
								<input type="url"
									name="<?php echo esc_attr( self::OPTION_KEY ); ?>[link_<?php echo esc_attr( $face ); ?>]"
									value="<?php echo esc_attr( $link_val ); ?>"
									placeholder="<?php echo esc_attr( $meta['default_link'] ); ?>"
									class="regular-text" />
							</td>
							<td>
								<div class="genio-cube-logo-field">
									<input type="hidden"
										class="genio-cube-logo-url"
										name="<?php echo esc_attr( self::OPTION_KEY ); ?>[logo_<?php echo esc_attr( $face ); ?>]"
										value="<?php echo esc_attr( $logo_val ); ?>" />
									<img class="genio-cube-logo-preview"
										src="<?php echo esc_attr( $logo_val ); ?>"
										style="width:36px;height:36px;object-fit:contain;background:#222;border-radius:4px;vertical-align:middle;margin-right:8px;<?php echo $logo_val ? '' : 'display:none;'; ?>" />
									<button type="button" class="button genio-cube-select-logo">Select image</button>
									<button type="button" class="button-link genio-cube-remove-logo" style="margin-left:8px;<?php echo $logo_val ? '' : 'display:none;'; ?>">Remove</button>
								</div>
							</td>
						</tr>
					<?php endforeach; ?>
					</tbody>
				</table>
				<?php submit_button(); ?>
			</form>
		</div>
		<?php
	}

	/**
	 * Registers (but does not print) the cube's CSS and JS. Enqueued only when
	 * the shortcode actually runs, so pages without the cube pay no cost.
	 */
	private function enqueue_assets() {

		// jQuery: WordPress already ships this, just declare the dependency.
		// (No separate enqueue call needed; 'jquery' is a registered WP handle.)

		// GSAP 2.1.3 (TweenMax). Kept at this version per the brief; the cube
		// script is written against it and modernising to GSAP 3 is a separate,
		// larger piece of work.
		wp_enqueue_script(
			'genio-cube-tweenmax',
			'https://cdnjs.cloudflare.com/ajax/libs/gsap/2.1.3/TweenMax.min.js',
			array(),
			'2.1.3',
			true
		);

		// GSAP 2.1.3 Draggable -- needed for the drag-to-spin control.
		wp_enqueue_script(
			'genio-cube-draggable',
			'https://cdnjs.cloudflare.com/ajax/libs/gsap/2.1.3/Draggable.min.js',
			array( 'genio-cube-tweenmax' ),
			'2.1.3',
			true
		);

		wp_enqueue_style(
			'genio-cube-style',
			GENIO_CUBE_URL . 'assets/css/genio-cube.css',
			array(),
			GENIO_CUBE_VERSION
		);

		wp_enqueue_script(
			'genio-cube-script',
			GENIO_CUBE_URL . 'assets/js/genio-cube.js',
			array( 'jquery', 'genio-cube-tweenmax', 'genio-cube-draggable' ),
			GENIO_CUBE_VERSION,
			true
		);
	}

	/**
	 * Maps the shortcode's friendly attribute values onto the numeric values the
	 * script and CSS actually need, and passes them to genio-cube.js as a small
	 * settings object (window.GenioCubeSettings) via wp_localize_script.
	 *
	 * Kept deliberately simple (three named presets per control) so the block
	 * sidebar, if built later, has clean choices to offer rather than raw numbers.
	 */
	private function get_settings( $atts ) {

		// SIZE -> a scale factor applied to the whole 480x480 stage.
		$size_map = array(
			'small'  => 0.65,
			'medium' => 1.0,
			'large'  => 1.35,
		);
		$size_key = isset( $size_map[ $atts['size'] ] ) ? $atts['size'] : 'medium';
		$scale    = $size_map[ $size_key ];

		// SOLVE SPEED -> the linked flickspeed (turn duration, seconds) and the
		// gap between solve moves (ms). The gap must always stay comfortably
		// above the turn duration or the cube's internal state corrupts, so
		// these are only ever offered as a matched pair, never independently.
		$speed_map = array(
			'slow'   => array( 'flickspeed' => 0.22, 'gap' => 300 ),
			'normal' => array( 'flickspeed' => 0.16, 'gap' => 200 ),
			'fast'   => array( 'flickspeed' => 0.11, 'gap' => 150 ),
		);
		$speed_key = isset( $speed_map[ $atts['solve_speed'] ] ) ? $atts['solve_speed'] : 'normal';
		$speed     = $speed_map[ $speed_key ];

		// SCRAMBLE (also drives solve length -- see brief, section 4 note).
		$scramble = absint( $atts['scramble'] );
		if ( $scramble < 2 ) {
			$scramble = 2; // needs at least one move to be a meaningful scramble
		}
		if ( $scramble > 60 ) {
			$scramble = 60; // sane upper bound so the hidden-scramble phase doesn't run too long
		}

		// POSITION -> left / center / right alignment of the wrapper.
		$align = in_array( $atts['align'], array( 'left', 'center', 'right' ), true ) ? $atts['align'] : 'center';

		// BACKGROUND -> solid (original look) or transparent.
		$background = ( 'transparent' === $atts['background'] ) ? 'transparent' : 'solid';

		return array(
			'scale'        => $scale,
			'sizeKey'      => $size_key,
			'align'        => $align,
			'background'   => $background,
			'startMoves'   => $scramble,
			'flickSpeed'   => $speed['flickspeed'],
			'solveGap'     => $speed['gap'],
		);
	}

	/**
	 * Shortcode handler: [genio_cube size="medium" align="center" solve_speed="normal" scramble="10" background="solid"]
	 */
	public function render_shortcode( $atts ) {

		$atts = shortcode_atts(
			array(
				'size'        => 'medium',
				'align'       => 'center',
				'solve_speed' => 'normal',
				'scramble'    => '10',
				'background'  => 'solid',
			),
			$atts,
			'genio_cube'
		);

		// Single-cube-per-page guard (brief, section 5). A second shortcode on
		// the same page would clash because the underlying script uses global
		// IDs and global state. Rather than render a broken second cube, show a
		// clear notice (visible to editors, harmless on the front end either way).
		if ( self::$rendered ) {
			// Note: deliberately no literal "[" / "]" shortcode brackets in
			// this string. If a theme or page builder runs do_shortcode()
			// more than once on the same content (common, and harmless for
			// plain HTML), literal shortcode syntax left in an already-
			// rendered notice would get matched and re-processed on the
			// second pass, nesting this notice inside itself.
			return '<div class="genio-cube-notice">Genio Cube: only one cube is supported per page. A second genio_cube shortcode on this page was not rendered.</div>';
		}
		self::$rendered = true;

		$this->enqueue_assets();

		$settings = $this->get_settings( $atts );

		// Pull in any face links/logos set on the Settings -> Genio Cube page.
		// Only non-empty overrides are sent, so the JS falls back to its own
		// placeholder defaults for anything left blank.
		$saved = get_option( self::OPTION_KEY, array() );
		$links = array();
		$logos = array();
		foreach ( self::FACES as $face => $meta ) {
			if ( ! empty( $saved[ "link_{$face}" ] ) ) {
				$links[ $face ] = esc_url_raw( $saved[ "link_{$face}" ] );
			}
			if ( ! empty( $saved[ "logo_{$face}" ] ) ) {
				$logos[ $face ] = esc_url_raw( $saved[ "logo_{$face}" ] );
			}
		}

		// Pass the per-instance settings to the script. wp_localize_script must
		// be called after the script it attaches to has been enqueued.
		wp_localize_script( 'genio-cube-script', 'GenioCubeSettings', array(
			'startMoves' => $settings['startMoves'],
			'flickSpeed' => $settings['flickSpeed'],
			'solveGap'   => $settings['solveGap'],
			'links'      => $links,
			'logos'      => $logos,
		) );

		$stage      = 480; // the cube's native, unscaled stage size (see CSS)
		$scaled     = round( $stage * $settings['scale'] );
		$wrapper_id = 'genio-cube-wrapper';

		ob_start();
		?>
		<div id="<?php echo esc_attr( $wrapper_id ); ?>"
			class="genio-cube-wrapper genio-cube-align-<?php echo esc_attr( $settings['align'] ); ?> genio-cube-bg-<?php echo esc_attr( $settings['background'] ); ?>"
			style="width:<?php echo esc_attr( $scaled ); ?>px;height:<?php echo esc_attr( $scaled ); ?>px;">

			<div id="holder" style="transform:scale(<?php echo esc_attr( $settings['scale'] ); ?>);">
				<div id="gb"></div>
				<div id="cc">
					<div id="group"></div>
				</div>
				<span id="count"></span>
			</div>

		</div>
		<?php
		return ob_get_clean();
	}
}

new Genio_Cube_Plugin();
