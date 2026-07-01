/* Wires the WordPress media library picker to each face's "Select image" /
 * "Remove" buttons on Settings -> Genio Cube. Only loaded on that page. */
jQuery(function ($) {
	var frame; // reused media frame

	$(".genio-cube-select-logo").on("click", function (e) {
		e.preventDefault();
		var $field = $(this).closest(".genio-cube-logo-field");
		var $urlInput = $field.find(".genio-cube-logo-url");
		var $preview = $field.find(".genio-cube-logo-preview");
		var $remove = $field.find(".genio-cube-remove-logo");

		frame = wp.media({
			title: "Select a logo",
			button: { text: "Use this logo" },
			multiple: false,
		});

		frame.on("select", function () {
			var attachment = frame.state().get("selection").first().toJSON();
			var url = (attachment.sizes && attachment.sizes.thumbnail) ? attachment.sizes.thumbnail.url : attachment.url;
			$urlInput.val(attachment.url); // full-size URL is what the cube actually uses
			$preview.attr("src", url).show();
			$remove.show();
		});

		frame.open();
	});

	$(".genio-cube-remove-logo").on("click", function (e) {
		e.preventDefault();
		var $field = $(this).closest(".genio-cube-logo-field");
		$field.find(".genio-cube-logo-url").val("");
		$field.find(".genio-cube-logo-preview").attr("src", "").hide();
		$(this).hide();
	});
});
