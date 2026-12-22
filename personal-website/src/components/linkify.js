// Plain Markdown leaves bare URLs as text; <url> makes them links.
// `[text](<url>)` is valid too, so existing links survive.
const BARE_URL = /(^|[\s(*_])(https?:\/\/[^\s<>()*]*[^\s<>()*.,;:!?'"_])/g;

export default function linkify(markdown) {
  return markdown.replace(BARE_URL, '$1<$2>');
}
