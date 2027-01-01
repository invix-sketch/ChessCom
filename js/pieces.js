/**
 * Cburnett chess pieces (Colin Burnett), transparent 45×45 SVGs.
 * Multi-licensed BSD / GPL / GFDL / CC BY-SA 3.0.
 * Source: https://commons.wikimedia.org/wiki/Template:SVG_chess_pieces
 *
 * Image URLs are resolved from this module so they stay correct under /ChessCom/.
 */

export function pieceSvg(type, color) {
  const file = (color === "w" ? "w" : "b") + type + ".svg";
  return '<img src="./pieces/' + file + '" alt="" draggable="false" />';
}
