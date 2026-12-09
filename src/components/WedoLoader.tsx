/**
 * WeDo's loading screen (docs/design/carga): the symbol draws itself once
 * (~1.5 s) and the spark pulses until the first screen is ready.
 *
 * It's in the root layout, so it's in the very first HTML (before any JS).
 * The inline script hides it when the document has finished arriving (with
 * streaming, that's when the first screen has its data), after at least
 * 600 ms so the animation isn't cut short. Only on a full load: client
 * navigations keep the root layout, so it never shows again (the screens
 * have their own skeletons). It's hidden, not removed, so React keeps
 * owning the node; if the script ever failed, CSS hides it after 10 s.
 */
// It doesn't touch any node React owns (that could clash with hydration): it
// adds a style rule to <head>. The 600 ms count from when the loader appears.
const DISMISS = `(function () {
  var shownAt = performance.now();
  var MIN = 600;
  function rule(css) {
    var style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
  }
  function hide() {
    setTimeout(function () {
      rule("#wd-loader{opacity:0;pointer-events:none}");
      setTimeout(function () { rule("#wd-loader{display:none}"); }, 220);
    }, Math.max(0, MIN - (performance.now() - shownAt)));
  }
  if (document.readyState === "complete") hide();
  else window.addEventListener("load", hide, { once: true });
})();`;

export function WedoLoader() {
  return (
    <>
      <div id="wd-loader" className="wd-loader" role="status" aria-label="Cargando WeDo">
        <svg width="168" height="139" viewBox="-6 4 116 96" fill="none" aria-hidden="true">
          <defs>
            <mask id="wd-loader-left" maskUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="160">
              <rect x="-20" y="-20" width="160" height="160" fill="black" />
              <path
                d="M10 80 C 10 66, 20 58, 30 58 C 36 58, 40 61, 44 65 L 52 73"
                stroke="white"
                strokeWidth="26"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </mask>
          </defs>
          <path
            className="wdl-body"
            pathLength={1}
            d="M10 80 C 10 66, 20 58, 30 58 C 36 58, 40 61, 44 65 L 52 73"
            stroke="#2475F5"
            strokeWidth="26"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            className="wdl-body wdl-b2"
            pathLength={1}
            d="M52 73 L 60 65 C 64 61, 68 58, 74 58 C 84 58, 92 64, 92 74"
            stroke="#9452EE"
            strokeWidth="26"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            className="wdl-over"
            d="M52 73 L 60 65 C 64 61, 68 58, 74 58 C 84 58, 92 64, 92 74"
            stroke="#1E35A0"
            strokeWidth="26"
            strokeLinecap="round"
            strokeLinejoin="round"
            mask="url(#wd-loader-left)"
          />
          <circle className="wdl-head" cx="29" cy="31" r="12.5" fill="#2475F5" />
          <circle className="wdl-head wdl-h2" cx="70" cy="30" r="12.5" fill="#9452EE" />
          <path className="wdl-spark" d="M86 22 L92 10" stroke="#9452EE" strokeWidth="5.5" strokeLinecap="round" />
          <path className="wdl-spark wdl-s2" d="M93 31 L104 25" stroke="#9452EE" strokeWidth="5.5" strokeLinecap="round" />
        </svg>
        <span aria-hidden className="wdl-word">
          <span className="wdl-we">We</span>
          <span className="wdl-do">Do</span>
        </span>
      </div>
      <script dangerouslySetInnerHTML={{ __html: DISMISS }} />
    </>
  );
}
