/* =============================================================================
 * WordPress loads jQuery in noConflict mode, so the bare global "$" is NOT
 * defined -- only "jQuery" is. The whole file below (unchanged from the
 * supplied pen otherwise) is wrapped in this IIFE so "$" resolves to jQuery
 * inside it, without touching global scope or clashing with other plugins.
 * ========================================================================== */
(function($){
/* =============================================================================
 * GENIO RUBIK'S CUBE - annotated source
 * -----------------------------------------------------------------------------
 * This is the original cube script with comments added throughout. No logic has
 * been changed. The comments explain what each part does and, importantly, mark
 * the exact places the WordPress controls need to hook into. Search the file for
 * "CONTROL:" to jump straight to every value a setting should drive.
 *
 * Dependencies (must be loaded before this script runs):
 *   - jQuery 3.7.1
 *   - GSAP 2.1.3 (TweenMax)
 *   - GSAP 2.1.3 Draggable (only if drag-to-spin is wired back in; see notes)
 *
 * SUMMARY OF CONTROL HOOKS (each is explained again inline lower down):
 *   1. SIZE        -> handled outside this file, by scaling the cube's wrapper
 *                     element in CSS. There is no size variable in here.
 *   2. POSITION    -> handled outside this file, by aligning the wrapper element
 *                     (left / centre / right) in CSS.
 *   3. SOLVE SPEED -> the gap between solve moves ("m*200" inside solveMe) plus
 *                     the per-turn animation duration ("flickspeed=.16" set in
 *                     startUp just before the solve begins). These two must move
 *                     together and the gap must always stay above the turn
 *                     duration, or the cube state corrupts. See notes at solveMe.
 *   4. SCRAMBLE    -> the "startMoves" variable. More moves = messier start.
 *   5. COMPLEXITY  -> in this build, complexity and scramble are the SAME lever.
 *                     The solve simply replays the scramble in reverse, so the
 *                     number of solve moves always equals the number of scramble
 *                     moves. There is no separate complexity value to expose.
 *                     See the note above startMoves at the bottom of the file.
 * ========================================================================== */


/* CodePen-only safety valve (from the original pen) has been removed for the
 * WordPress build -- it referenced window.CP, which does not exist on a live
 * site.
 *
 * WORDPRESS CONTROL WIRING
 * The plugin (genio-cube.php) passes per-instance values via
 * wp_localize_script into window.GenioCubeSettings = { startMoves, flickSpeed,
 * solveGap }. Every place below that reads from GenioCubeSettings falls back
 * to the original pen's default if it is missing, so this file still runs
 * standalone (e.g. for local testing outside WordPress). */
/*
 * Rubik's cube interaction
 * Copyright (c) 2026 by Peter Blay (https://codepen.io/peterb73/pen/gprgyK)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
/* Note: this is an MIT licence. The block above must stay in the file. */


/* ---- Reconstructed helpers (not from the original pen, added to make it run standalone) ---- */

/* Works out the x/y page coordinate of a pointer event, coping with both mouse
 * and touch. Used by the click-to-navigate wiring so a tap can be told apart
 * from a drag. */
function pointerEventToXY(e){
  var out = { x: 0, y: 0 };
  var oe = e.originalEvent || e;
  var touch = (oe.touches && oe.touches[0]) || (oe.changedTouches && oe.changedTouches[0]);
  if (touch){
    out.x = touch.pageX;
    out.y = touch.pageY;
  } else {
    out.x = e.pageX;
    out.y = e.pageY;
  }
  return out;
}

/* Reads the current x/y transform value off an element. The original pen used a
 * helper of its own for this; this version asks GSAP for the value. Used by
 * setSpin to mirror a drag handle's movement onto the cube. */
var GreenProp = {
  x: function(el){
    var node = el[0];
    if (window.gsap && gsap.getProperty) return gsap.getProperty(node, "x");
    return (node._gsTransform || {}).x || 0;
  },
  y: function(el){
    var node = el[0];
    if (window.gsap && gsap.getProperty) return gsap.getProperty(node, "y");
    return (node._gsTransform || {}).y || 0;
  }
};

/* ---- Genio cube customisation ---- */

/* The six face colours, as hex values. Each key is one physical side of the
 * cube. Editable. If you want these to be a control (for example a colour picker
 * per face in the block settings), this object is where the chosen values land. */
var faceColours = {
  top:    "#f5b700",
  back:   "#e8602c",
  right:  "#2ea86a",
  front:  "#d7263d",
  left:   "#1f6fb2",
  bottom: "#7a4fbf"
};

/* Where each side sends the visitor once the cube is solved and a sticker on
 * that side is clicked. One URL per side. These map to the six service pages. */
var faceLinks = {
  top:    "/service-one",
  back:   "/service-two",
  right:  "/service-three",
  front:  "/service-four",
  left:   "/service-five",
  bottom: "/service-six"
};

/* Which sticker ids belong to each physical side, in grid reading order
 * (top-left to bottom-right). The cube is made of 27 small cubes ("cubies"),
 * each with up to six faces, giving these 54 visible stickers. This mapping is
 * what lets the script tell when a whole side has become one solid colour. */
var faces = {
  top:    ["c1","c2","c3","c4","c5","c6","c7","c8","c9"],
  back:   ["c10","c11","c12","c22","c23","c24","c34","c35","c36"],
  // right, front, left: each row is ordered left→right as seen from outside that face.
  // rotationY:90 (right) maps local-left to world-front; cubie z+50 is front, so goes first.
  right:  ["c15","c14","c13","c27","c26","c25","c39","c38","c37"],
  // front: no Y rotation, but BoxPos lists cubies right→left (c9→c7); reverse so c7 (x-50) is first.
  front:  ["c18","c17","c16","c30","c29","c28","c42","c41","c40"],
  // left: rotationY:-90 maps local-left to world-back; cubie z-50 is back, so goes first.
  left:   ["c21","c20","c19","c33","c32","c31","c45","c44","c43"],
  bottom: ["c46","c47","c48","c49","c50","c51","c52","c53","c54"]
};

/* Builds a temporary placeholder logo (a single white letter on a transparent
 * background) as an inline SVG. In the real build these are swapped for the
 * actual service logos. */
function placeholderLogo(letter){
  var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>"
    + "<text x='50' y='74' font-family='Arial,Helvetica,sans-serif' font-size='82' font-weight='700' fill='white' text-anchor='middle'>"
    + letter + "</text></svg>";
  return "url(\"data:image/svg+xml;utf8," + encodeURIComponent(svg) + "\")";
}

/* One logo per side, keyed by that side's colour. The logo is later sliced
 * across the nine stickers of a side so it assembles as the side solves. Right
 * now every side uses a placeholder "G"; replace with the six service logos. */
var faceLogos = {};
faceLogos[faceColours.top]    = placeholderLogo("G");
faceLogos[faceColours.back]   = placeholderLogo("G");
faceLogos[faceColours.right]  = placeholderLogo("G");
faceLogos[faceColours.front]  = placeholderLogo("G");
faceLogos[faceColours.left]   = placeholderLogo("G");
faceLogos[faceColours.bottom] = placeholderLogo("G");

/* WORDPRESS OVERRIDES: Settings -> Genio Cube lets an editor set a real link
 * and upload a real logo per face without touching this file. Anything left
 * blank on that settings page is simply not sent here, so the placeholder
 * defaults above (and the defaults in faceLinks) still apply for those faces. */
if (window.GenioCubeSettings) {
  if (window.GenioCubeSettings.links) {
    for (var __f in window.GenioCubeSettings.links) {
      if (window.GenioCubeSettings.links[__f]) { faceLinks[__f] = window.GenioCubeSettings.links[__f]; }
    }
  }
  if (window.GenioCubeSettings.logos) {
    for (var __g in window.GenioCubeSettings.logos) {
      if (window.GenioCubeSettings.logos[__g] && faceColours[__g]) {
        faceLogos[faceColours[__g]] = 'url("' + window.GenioCubeSettings.logos[__g] + '")';
      }
    }
  }
}

/* Lookup tables, filled in once at start-up.
 *   obById   - sticker id -> the DOM selector for that sticker
 *   cellById - sticker id -> its position 0..8 within its side (for slicing the logo) */
var obById = {}, cellById = {};
function buildLookups(){
  for (var i=0;i<BoxPos.length;i++){ obById[BoxPos[i].id] = BoxPos[i].ob; }
  for (var f in faces){
    faces[f].forEach(function(id, idx){ cellById[id] = idx; });
  }
}

/* Applies the chosen faceColours to the cube's colour data (BoxPos), so the
 * cube starts in the brand palette rather than the default rubik colours. */
function applyFaceColours(){
  for (var f in faces){
    faces[f].forEach(function(id){
      for (var i=0;i<BoxPos.length;i++){
        if (BoxPos[i].id===id){ BoxPos[i].clr = faceColours[f]; }
      }
    });
  }
}

/* Returns the current colour of a given sticker id. */
function clrOf(id){
  for (var i=0;i<BoxPos.length;i++){ if(BoxPos[i].id===id) return BoxPos[i].clr; }
}

/* Checks each side. If all nine stickers on a side share one colour, that side
 * is "solved", so the matching logo is sliced across its nine stickers and a
 * "solved" class is added. If a side is mixed, the logo and class are removed.
 * Runs after every turn so logos appear and disappear as sides come together. */
function checkFaces(){
  for (var f in faces){
    var ids = faces[f];
    var first = clrOf(ids[0]);
    var uniform = true;
    for (var k=1;k<ids.length;k++){ if(clrOf(ids[k])!==first){ uniform=false; break; } }
    for (var j=0;j<ids.length;j++){
      var b = $(obById[ids[j]]).find("b");
      if (uniform){
        var idx = cellById[ids[j]];
        b.find("i").css({
          "background-image": faceLogos[first] || "none",
          "background-position": ((idx%3)*50)+"% "+(Math.floor(idx/3)*50)+"%"
        });
        b.addClass("solved");
      } else {
        b.removeClass("solved");
      }
    }
  }
}

/* Makes every sticker clickable, but only once (navWired guards against double
 * wiring). A short press is treated as a click and follows that side's link; a
 * press that moves more than 8px is treated as a drag and ignored, so spinning
 * the cube does not accidentally navigate. */
var navWired = false;
function wireFaceLinks(){
  if (navWired) return; navWired = true;
  for (var f in faces){
    (function(face){
      faces[face].forEach(function(id){
        var b = $(obById[id]).find("b");
        b.css("cursor","pointer");
        var dn = null;
        b.on("mousedown touchstart", function(e){ var p = pointerEventToXY(e); dn = {x:p.x, y:p.y}; });
        b.on("mouseup touchend", function(e){
          if (!dn) return;
          var p = pointerEventToXY(e);
          var moved = Math.abs(p.x - dn.x) + Math.abs(p.y - dn.y);
          dn = null;
          if (moved < 8 && faceLinks[face]){ window.location.href = faceLinks[face]; }
        });
      });
    })(f);
  }
}

/* Fires once, the instant the cube finishes solving itself. Turns interaction
 * on, makes sure all six logos are showing, and wires up the clickable links. */
var solvedDone = false;
function onSolved(){
  if (solvedDone || solveLock) return;
  solvedDone = true;
  cubeOn = true;
  checkFaces();      // make sure all six logos are showing
  wireFaceLinks();   // make each side clickable
  wireDragToSpin();  // let visitors grab the solved cube and spin it by hand
}

/* DRAG-TO-SPIN. Was present in the original pen but not wired up (the brief
 * flagged it as a small separate task). Only takes effect once the cube has
 * solved (cubeOn), so it never interferes with the scramble/solve animation.
 * Dragging pauses the automatic tumble; the cube stays wherever the visitor
 * leaves it (does not resume auto-tumbling on release).
 *
 * Reuses the original pen's own architecture: #gb is an invisible tracking
 * plane (setSpin() already reads its x/y and applies them as #cc's rotation);
 * Draggable tracks drag movement on #gb, but "trigger" is set to #holder (the
 * visible, correctly-sized cube stage) so that is what visitors actually grab
 * -- #holder's own size/position/scale is untouched. */
var dragWired = false;
function wireDragToSpin(){
  if (dragWired) return;
  if (typeof Draggable === "undefined") return; // Draggable script failed to load; fail quietly
  dragWired = true;

  Draggable.create($("#gb")[0], {
    type: "x,y",
    trigger: $("#holder")[0],
    cursor: "grab",
    allowNativeTouchScrolling: false,
    onPress: function(){
      if (!cubeOn) { this.endDrag(); return; }
      // Pause the two continuous tumble tweens so manual spin takes over cleanly.
      TweenMax.getTweensOf($("#cc")).forEach(function(t){ t.pause(); });
    },
    onDrag: setSpin
  });
}
/* ---- end customisation ---- */

/* Sets up the 3D scene and snaps all 27 cubies into their starting positions.
 * The perspective:400 and the +/-50 offsets define the cube's built size in the
 * scene. Do NOT resize by editing these numbers; resize by scaling the wrapper
 * in CSS instead (see the SIZE control note at the top). */
function init(){TweenMax.set($("#holder"),{perspective:400,transformStyle:"preserve-3d"});TweenMax.set($("#cc"),{transformStyle:"preserve-3d"});TweenMax.set($("#gb"),{transformStyle:"preserve-3d",z:-100});TweenMax.set($("#group"),{transformStyle:"preserve-3d"});TweenMax.set($(".cube"),{transformStyle:"preserve-3d"});TweenMax.set($(".cube span"),{transformStyle:"preserve-3d"});$(".cube").each(function(){for(c=0;c<BoxSet.length;c++){TweenMax.set($(this).find("span").eq(c),BoxSet[c])}});TweenMax.set($("#c1"),{transformOrigin:"",x:-50,y:-50,z:-50});TweenMax.set($("#c2"),{transformOrigin:"",x:0,y:-50,z:-50});TweenMax.set($("#c3"),{transformOrigin:"",x:50,y:-50,z:-50});TweenMax.set($("#c4"),{transformOrigin:"",x:-50,y:-50,z:0});TweenMax.set($("#c5"),{transformOrigin:"",x:0,y:-50,z:0});TweenMax.set($("#c6"),{transformOrigin:"",x:50,y:-50,z:0});TweenMax.set($("#c7"),{transformOrigin:"",x:-50,y:-50,z:50});TweenMax.set($("#c8"),{transformOrigin:"",x:0,y:-50,z:50});TweenMax.set($("#c9"),{transformOrigin:"",x:50,y:-50,z:50});TweenMax.set($("#c10"),{transformOrigin:"",x:-50,y:0,z:-50});TweenMax.set($("#c11"),{transformOrigin:"",x:0,y:0,z:-50});TweenMax.set($("#c12"),{transformOrigin:"",x:50,y:0,z:-50});TweenMax.set($("#c13"),{transformOrigin:"",x:-50,y:0,z:0});TweenMax.set($("#c14"),{transformOrigin:"",x:0,y:0,z:0});TweenMax.set($("#c15"),{transformOrigin:"",x:50,y:0,z:0});TweenMax.set($("#c16"),{transformOrigin:"",x:-50,y:0,z:50});TweenMax.set($("#c17"),{transformOrigin:"",x:0,y:0,z:50});TweenMax.set($("#c18"),{transformOrigin:"",x:50,y:0,z:50});TweenMax.set($("#c19"),{transformOrigin:"",x:-50,y:50,z:-50});TweenMax.set($("#c20"),{transformOrigin:"",x:0,y:50,z:-50});TweenMax.set($("#c21"),{transformOrigin:"",x:50,y:50,z:-50});TweenMax.set($("#c22"),{transformOrigin:"",x:-50,y:50,z:0});TweenMax.set($("#c23"),{transformOrigin:"",x:0,y:50,z:0});TweenMax.set($("#c24"),{transformOrigin:"",x:50,y:50,z:0});TweenMax.set($("#c25"),{transformOrigin:"",x:-50,y:50,z:50});TweenMax.set($("#c26"),{transformOrigin:"",x:0,y:50,z:50});TweenMax.set($("#c27"),{transformOrigin:"",x:50,y:50,z:50});}

/* The start-up sequence. This is the busiest function for the controls, so the
 * lines that matter are flagged below.
 *   1. Snapshots the solved colour layout into checkPos (used later to detect
 *      when the cube is solved again).
 *   2. Hides the cube, then starts two never-ending rotations so it tumbles on
 *      two axes the whole time.
 *   3. Scrambles the cube with a burst of random moves while it is hidden.
 *   4. Reveals the cube (already scrambled) and starts the visible solve. */
function startUp(){
  checkPos=[];for(var e=0;e<BoxPos.length;e++){checkPos[e]={id:BoxPos[e].id,ob:BoxPos[e].ob,clr:BoxPos[e].clr}}
  TweenMax.set($("#cc"),{visibility:"hidden"});

  /* CONTROL (optional, not requested): continuous tumble speed. These two tweens
   * spin the whole cube forever. The numbers 14 and 22 are seconds per full
   * rotation on the Y and X axes; larger = slower, gentler tumble. */
  TweenMax.to($("#cc"),14,{rotationY:"+=360",repeat:-1,ease:Linear.easeNone});
  TweenMax.to($("#cc"),22,{rotationX:"+=360",repeat:-1,ease:Linear.easeNone});

  /* During the hidden scramble, turns animate at .04s each (fast). This phase is
   * not visible, so its speed has little visual effect; leave as is unless the
   * scramble takes too long to complete. */
  flickspeed=.04;

  /* "step" is the gap in milliseconds between scramble moves. */
  var step=70;

  /* CONTROL: SCRAMBLE / COMPLEXITY. This loop fires the random scramble moves.
   * Note the loop runs from m=1 while m<startMoves, so the actual number of
   * moves is (startMoves - 1). Each move picks one of the nine slice turns
   * (g1..g9) and a random direction. Because the solve later replays these in
   * reverse, this single count sets BOTH how messy the start looks AND how many
   * moves the solve takes. Drive "startMoves" from the control. */
  for(m=1;m<startMoves;m++){
    setTimeout(function(){
      var t=Math.ceil(Math.random()*9);
      var n=Math.floor(Math.random()*2);
      window["g"+t](n==0?"c":"a")
    },m*step)
  }

  /* After the scramble finishes, reveal the cube and begin the visible solve.
   * CONTROL: SOLVE SPEED (part 1 of 2). flickspeed here is the per-turn
   * animation duration for the visible solve, in seconds (.16 = 160ms). The
   * other half of the solve-speed control is the gap inside solveMe. Keep the
   * gap comfortably larger than this value. */
  setTimeout(function(){
    TweenMax.set($("#cc"),{visibility:"visible"});
    flickspeed = (window.GenioCubeSettings && window.GenioCubeSettings.flickSpeed) ? window.GenioCubeSettings.flickSpeed : .16;
    solveMe()
  },startMoves*step+250)
}

/* Resets the move counter. */
function helper(){countMoves=0}

/* After each turn, compares the current colour layout against the solved
 * snapshot. If nothing is out of place, the cube is solved, so onSolved fires. */
function check(){var e=0;for(i in BoxPos){if(checkPos[i].clr!=BoxPos[i].clr){e++}}if(e==0){onSolved()}}

/* Mirrors a drag handle's movement onto the cube so a visitor can spin it by
 * dragging. Only active when cubeOn is true. Note: this is defined but is not
 * called anywhere in this file, and no Draggable is created here, so drag-to-
 * spin is currently dormant. The cube's movement comes purely from the two
 * tumble tweens in startUp. Wire up Draggable on #gb if you want drag control. */
function setSpin(){if(cubeOn==true){TweenMax.set($("#cc"),{rotationY:GreenProp.x($("#gb")),rotationX:-GreenProp.y($("#gb"))})}}

/* ---- The nine slice-turn functions, g1 to g9 ----
 * Each one grabs the nine cubies in one slice of the cube, parents them to the
 * temporary #group element, and rotates that group 90 degrees one way or the
 * other. The argument is the direction ("c"/"a" for clockwise/anticlockwise, or
 * the X-axis turns use "a" for one way). On completion, resetme tidies up.
 *   g1, g2, g3 - the three vertical slices, turned on the X axis
 *   g4, g5, g6 - the three horizontal slices, turned on the Y axis
 *   g7, g8, g9 - the three front-to-back slices, turned on the Z axis
 * flickspeed (set elsewhere) is the duration of every one of these turns. */
function g9(e){var t=new Array(1,2,3,10,11,12,19,20,21);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="c"){TweenMax.to($("#group"),flickspeed,{rotationZ:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g9",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationZ:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g9",e]})}}
function g8(e){var t=new Array(4,5,6,13,14,15,22,23,24);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="c"){TweenMax.to($("#group"),flickspeed,{rotationZ:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g8",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationZ:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g8",e]})}}
function g7(e){var t=new Array(7,8,9,16,17,18,25,26,27);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="c"){TweenMax.to($("#group"),flickspeed,{rotationZ:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g7",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationZ:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g7",e]})}}
function g6(e){var t=new Array(19,20,21,22,23,24,25,26,27);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="c"){TweenMax.to($("#group"),flickspeed,{rotationY:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g6",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationY:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g6",e]})}}
function g5(e){var t=new Array(10,11,12,13,14,15,16,17,18);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="c"){TweenMax.to($("#group"),flickspeed,{rotationY:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g5",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationY:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g5",e]})}}
function g4(e){var t=new Array(1,2,3,4,5,6,7,8,9);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="c"){TweenMax.to($("#group"),flickspeed,{rotationY:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g4",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationY:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g4",e]})}}
function g3(e){var t=new Array(3,6,9,12,15,18,21,24,27);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="a"){TweenMax.to($("#group"),flickspeed,{rotationX:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g3",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationX:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g3",e]})}}
function g2(e){var t=new Array(2,5,8,11,14,17,20,23,26);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="a"){TweenMax.to($("#group"),flickspeed,{rotationX:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g2",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationX:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g2",e]})}}
function g1(e){var t=new Array(1,4,7,10,13,16,19,22,25);for(g in t){$("#c"+t[g]).appendTo("#group")}if(e=="a"){TweenMax.to($("#group"),flickspeed,{rotationX:90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g1",e]})}else{TweenMax.to($("#group"),flickspeed,{rotationX:-90,ease:Back.easeOut,onComplete:resetme,onCompleteParams:["g1",e]})}}

/* Runs at the end of every turn. It:
 *   - bumps and displays the move counter (#count),
 *   - snapshots the colours into tempPos,
 *   - looks up the correct colour-swap map for whichever slice just turned
 *     (the long "cXX|cYY" lists, one set per g1..g9) and applies it via remap,
 *     so the colour data follows the cubies to their new positions,
 *   - then, after a 10ms beat, drops the cubies back under #cc, zeroes the
 *     group's rotation, repaints every sticker, checks for a solve, refreshes
 *     the logos, and (while scrambling) records the move so it can be undone. */
function resetme(e,t){countMoves++;$("#count").text(countMoves);tempPos=[];for(var n=0;n<BoxPos.length;n++){tempPos[n]={id:BoxPos[n].id,ob:BoxPos[n].ob,clr:BoxPos[n].clr}}if(e=="g1"){r=[];var r=new Array("c18|c1","c30|c4","c42|c7","c52|c18","c49|c30","c46|c42","c1|c34","c4|c22","c7|c10","c34|c52","c22|c49","c10|c46","c19|c21","c20|c33","c21|c45","c33|c44","c45|c43","c44|c31","c43|c19","c31|c20")}if(e=="g2"){r=[];var r=new Array("c17|c2","c29|c5","c41|c8","c53|c17","c50|c29","c47|c41","c2|c35","c5|c23","c8|c11","c35|c53","c23|c50","c11|c47")}if(e=="g3"){r=[];var r=new Array("c16|c3","c28|c6","c40|c9","c54|c16","c51|c28","c48|c40","c3|c36","c6|c24","c9|c12","c12|c48","c24|c51","c36|c54","c13|c37","c14|c25","c15|c13","c25|c38","c27|c14","c37|c39","c38|c27","c39|c15")}if(e=="g4"){r=[];var r=new Array("c1|c3","c2|c6","c3|c9","c6|c8","c9|c7","c8|c4","c7|c1","c4|c2","c16|c19","c17|c20","c18|c21","c19|c10","c20|c11","c21|c12","c10|c13","c11|c14","c12|c15","c13|c16","c14|c17","c15|c18")}if(e=="g5"){r=[];var r=new Array("c30|c33","c29|c32","c28|c31","c31|c22","c32|c23","c33|c24","c22|c25","c23|c26","c24|c27","c25|c28","c26|c29","c27|c30")}if(e=="g6"){r=[];var r=new Array("c40|c43","c41|c44","c42|c45","c43|c34","c44|c35","c45|c36","c34|c37","c35|c38","c36|c39","c37|c40","c38|c41","c39|c42","c54|c52","c51|c53","c48|c54","c47|c51","c46|c48","c49|c47","c52|c46","c53|c49")}if(e=="g7"){r=[];var r=new Array("c18|c16","c17|c28","c16|c40","c28|c41","c40|c42","c41|c30","c42|c18","c30|c17","c7|c15","c8|c27","c9|c39","c15|c54","c27|c53","c39|c52","c54|c43","c53|c31","c52|c19","c43|c7","c31|c8","c19|c9")}if(e=="g8"){r=[];var r=new Array("c4|c14","c5|c26","c6|c38","c14|c51","c26|c50","c38|c49","c51|c44","c50|c32","c49|c20","c44|c4","c32|c5","c20|c6")}if(e=="g9"){r=[];var r=new Array("c1|c13","c2|c25","c3|c37","c13|c48","c25|c47","c37|c46","c48|c45","c47|c33","c46|c21","c45|c1","c33|c2","c21|c3","c10|c12","c11|c24","c12|c36","c24|c35","c36|c34","c35|c22","c34|c10","c22|c11")}for(f in r){var i=r[f].split("|");if(t=="a"){remap(i[0],i[1])}else{remap(i[1],i[0])}}setTimeout(function(){$("#group div").appendTo("#cc");TweenMax.set($("#group"),{rotationX:0,rotationY:0,rotationZ:0});for(c in BoxPos){$(BoxPos[c].ob).find("b").css("backgroundColor",BoxPos[c].clr)}check();checkFaces();if(solveLock==true){solvePos.unshift(e+"|"+t)}},10)}

/* Plays back the recorded scramble in reverse to solve the cube. solveLock is
 * switched off so these replayed moves are not themselves recorded. For each
 * stored move it fires the same slice turn in the opposite direction.
 *
 * CONTROL: SOLVE SPEED (part 2 of 2). "m*200" is the gap, in milliseconds,
 * between each solve move. This is the main solve-speed dial. It MUST stay
 * comfortably above the per-turn animation duration set in startUp
 * (flickspeed=.16, i.e. 160ms); at the current 200ms there is roughly a 40ms
 * safety margin. If the gap drops to or below the turn duration the next move
 * starts before the previous one has finished settling and the cube state
 * corrupts. If you expose a single speed slider, scale this gap and the
 * flickspeed together and clamp so the gap always exceeds the turn duration. */
function solveMe(){
  solveLock=false;
  var minGap = Math.round(flickspeed*1000) + 40;
  var gap = (window.GenioCubeSettings && window.GenioCubeSettings.solveGap) ? window.GenioCubeSettings.solveGap : 200;
  if (gap < minGap) { gap = minGap; }
  for(m=0;m<solvePos.length;m++){setTimeout(function(){var e=solvePos[0].split("|");var t;if(e[1]=="c"){t="a"}else{t="c"}window[e[0]](t);solvePos.shift()},m*gap)}
}

/* The colour-follows-cubie swap used by resetme. Copies the colour from one
 * position onto another according to the turn's swap map. */
function remap(e,t){for(m in tempPos){if(tempPos[m].id==e){for(n in BoxPos){if(BoxPos[n].id==t){BoxPos[n].clr=tempPos[m].clr}}}}}

/* Geometry for the six faces of each small cubie (rotation/offset of each face).
 * This is structural; leave it alone. */
var BoxSet=new Array({rotationX:90,x:-25,y:-50,z:0},{rotationX:-90,x:-25,y:0,z:0},{rotationY:0,x:-25,y:-25,z:-25},{rotationY:-90,x:-50,y:-25,z:0},{rotationY:90,x:0,y:-25,z:-0},{rotationY:0,x:-25,y:-25,z:25});

/* The master colour map: every one of the 54 stickers, with its id, the DOM
 * selector for that sticker (ob), and its starting colour (clr). applyFaceColours
 * overwrites these default colour names with the brand hex values at start-up.
 * This is the cube's source of truth for what colour sits where. */
var BoxPos=new Array({id:"c1",ob:"#c1 .top",clr:"yellow"},{id:"c2",ob:"#c2 .top",clr:"yellow"},{id:"c3",ob:"#c3 .top",clr:"yellow"},{id:"c4",ob:"#c4 .top",clr:"yellow"},{id:"c5",ob:"#c5 .top",clr:"yellow"},{id:"c6",ob:"#c6 .top",clr:"yellow"},{id:"c7",ob:"#c7 .top",clr:"yellow"},{id:"c8",ob:"#c8 .top",clr:"yellow"},{id:"c9",ob:"#c9 .top",clr:"yellow"},{id:"c10",ob:"#c1 .back",clr:"orange"},{id:"c11",ob:"#c2 .back",clr:"orange"},{id:"c12",ob:"#c3 .back",clr:"orange"},{id:"c13",ob:"#c3 .right",clr:"green"},{id:"c14",ob:"#c6 .right",clr:"green"},{id:"c15",ob:"#c9 .right",clr:"green"},{id:"c16",ob:"#c9 .front",clr:"red"},{id:"c17",ob:"#c8 .front",clr:"red"},{id:"c18",ob:"#c7 .front",clr:"red"},{id:"c19",ob:"#c7 .left",clr:"blue"},{id:"c20",ob:"#c4 .left",clr:"blue"},{id:"c21",ob:"#c1 .left",clr:"blue"},{id:"c22",ob:"#c10 .back",clr:"orange"},{id:"c23",ob:"#c11 .back",clr:"orange"},{id:"c24",ob:"#c12 .back",clr:"orange"},{id:"c25",ob:"#c12 .right",clr:"green"},{id:"c26",ob:"#c15 .right",clr:"green"},{id:"c27",ob:"#c18 .right",clr:"green"},{id:"c28",ob:"#c18 .front",clr:"red"},{id:"c29",ob:"#c17 .front",clr:"red"},{id:"c30",ob:"#c16 .front",clr:"red"},{id:"c31",ob:"#c16 .left",clr:"blue"},{id:"c32",ob:"#c13 .left",clr:"blue"},{id:"c33",ob:"#c10 .left",clr:"blue"},{id:"c34",ob:"#c19 .back",clr:"orange"},{id:"c35",ob:"#c20 .back",clr:"orange"},{id:"c36",ob:"#c21 .back",clr:"orange"},{id:"c37",ob:"#c21 .right",clr:"green"},{id:"c38",ob:"#c24 .right",clr:"green"},{id:"c39",ob:"#c27 .right",clr:"green"},{id:"c40",ob:"#c27 .front",clr:"red"},{id:"c41",ob:"#c26 .front",clr:"red"},{id:"c42",ob:"#c25 .front",clr:"red"},{id:"c43",ob:"#c25 .left",clr:"blue"},{id:"c44",ob:"#c22 .left",clr:"blue"},{id:"c45",ob:"#c19 .left",clr:"blue"},{id:"c46",ob:"#c19 .bottom",clr:"lightgrey"},{id:"c47",ob:"#c20 .bottom",clr:"lightgrey"},{id:"c48",ob:"#c21 .bottom",clr:"lightgrey"},{id:"c49",ob:"#c22 .bottom",clr:"lightgrey"},{id:"c50",ob:"#c23 .bottom",clr:"lightgrey"},{id:"c51",ob:"#c24 .bottom",clr:"lightgrey"},{id:"c52",ob:"#c25 .bottom",clr:"lightgrey"},{id:"c53",ob:"#c26 .bottom",clr:"lightgrey"},{id:"c54",ob:"#c27 .bottom",clr:"lightgrey"});

/* ---- Runtime state variables ---- */
var tempPos=new Array;     // working snapshot used during a turn
var flick=false;           // (drag state, unused in this build)
var flicked;               // (drag state, unused in this build)
var flickstart;            // (drag state, unused in this build)
var flickspeed=.5;         // current turn duration; overwritten in startUp (scramble .04, solve .16)
var flickend;              // (drag state, unused in this build)
var cubeOn=false;          // becomes true once solved, enabling interaction
var startMoves = (window.GenioCubeSettings && window.GenioCubeSettings.startMoves) ? Math.max(2, Math.min(60, window.GenioCubeSettings.startMoves)) : 10;         /* CONTROL: SCRAMBLE / COMPLEXITY. Number used by the
                            * scramble loop. Actual moves performed = startMoves-1
                            * (the loop starts at 1). Higher = messier start AND a
                            * longer solve, because solve replays scramble in
                            * reverse. There is no separate complexity value:
                            * scramble depth and solve length are the same thing
                            * in this build. Drive this from the control. */
var countMoves=0;          // running move counter shown in #count
var checkPos=new Array;    // snapshot of the solved layout, for solve detection
var solvePos=new Array;    // recorded scramble moves, replayed in reverse to solve
var solveLock=true;        // true while recording the scramble; false during solve

/* Kicks everything off once the page (and jQuery) are ready:
 * builds the lookups, applies the brand colours, generates the 27 cubie DOM
 * elements inside #cc, shows the right sticker faces with their colours, then
 * runs init() and startUp(). NOTE: this expects the container elements
 * (#holder, #cc, #gb, #group and the #count display) and the cube's CSS to
 * already exist on the page. Neither is created here. */
$(document).ready(function(){buildLookups();applyFaceColours();for(c=0;c<27;c++){$("#cc").append('<div id="c'+(c+1)+'" class="cube"><span class="top"><b><i></i></b></span><span class="bottom"><b><i></i></b></span><span class="back"><b><i></i></b></span><span class="left"><b><i></i></b></span><span class="right"><b><i></i></b></span><span class="front"><b><i></i></b></span></div>')}$(".cube span b").hide();for(c in BoxPos){$(BoxPos[c].ob).find("b").show();$(BoxPos[c].ob).find("b").css("backgroundColor",BoxPos[c].clr);$(BoxPos[c].ob).find("b").attr("data-id",BoxPos[c].id)}init();startUp()});


/* The scramble loop (startUp) and solveMe() call the slice-turn functions
 * dynamically by name via window["g"+t](...) / window[e[0]](...). Now that
 * the whole file is wrapped in the IIFE above (to fix the jQuery noConflict
 * "$ is not a function" error), g1..g9 are local to that closure and are NOT
 * automatically on window anymore -- so those dynamic calls would silently
 * fail and no turn would ever actually happen. Explicitly expose them here. */
window.g1 = g1; window.g2 = g2; window.g3 = g3;
window.g4 = g4; window.g5 = g5; window.g6 = g6;
window.g7 = g7; window.g8 = g8; window.g9 = g9;

})(jQuery);
