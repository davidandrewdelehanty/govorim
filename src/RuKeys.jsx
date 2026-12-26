// An on-screen keyboard laid out like the Russian one on a computer (ЙЦУКЕН):
// every letter has its own key, ё top left, nothing to press and hold.
var ROWS = ["ё", "йцукенгшщзхъ", "фывапролджэ", "ячсмитьбю"];
var KEY = "calc((100% - 44px) / 12)";   // twelve keys and their gaps fill the widest row
var cap = {
  height: 46, padding: 0, border: "none", borderRadius: 6, background: "#fff", color: "#000", cursor: "pointer",
  boxShadow: "0 1px 0 rgba(0,0,0,.4)", fontFamily: "system-ui,-apple-system,sans-serif", fontSize: 20,
  touchAction: "manipulation", userSelect: "none", WebkitUserSelect: "none",
};

// look(ch) may return a style and a disabled flag for a key. Unless yo is set
// the game counts ё as е, so the ё key types е.
export default function RuKeys({ onKey, onErase, onEnter, enterOff, look, yo }) {
  var key = function (ch) {
    var l = (look && look(ch)) || {};
    return <button type="button" key={ch} disabled={l.disabled} onClick={function () { onKey(ch === "ё" && !yo ? "е" : ch); }}
      style={Object.assign({ width: KEY, flex: "none" }, cap, l.style)}>{ch}</button>;
  };
  var side = Object.assign({ flex: "none", width: "calc(1.5 * " + KEY + ")" }, cap, { background: "#aeb4bd", fontSize: 17 });
  return (
    <div lang="ru" style={{ width: "100%", maxWidth: 480, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 8, padding: "8px 3px", borderRadius: 10, background: "#d2d5db" }}>
      {ROWS.map(function (letters, i) {
        return (
          <div key={i} style={{ display: "flex", justifyContent: i === 0 ? "flex-start" : "center", gap: 4 }}>
            {letters.split("").map(key)}
            {i === 3 && onErase && <button type="button" aria-label="Delete" onClick={onErase} style={Object.assign({}, side, { marginLeft: 6 })}>⌫</button>}
          </div>
        );
      })}
      {onEnter && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" disabled={enterOff} onClick={onEnter}
            style={Object.assign({}, cap, { padding: "0 22px", fontSize: 16, background: "#aeb4bd", opacity: enterOff ? .5 : 1 })}>Enter</button>
        </div>
      )}
    </div>
  );
}
