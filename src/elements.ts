const words = (names: string): Set<string> => new Set(names.split(" "))

/** Elements whose whitespace is part of the content. */
export const keepSpace = words("pre script style textarea")

/** Elements that start and end a line by default. */
export const blockElements = words(
    "address article aside blockquote body caption center col colgroup dd details dialog dir div dl dt" +
    " fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html legend li main menu nav" +
    " ol optgroup option p pre search section summary table tbody td tfoot th thead tr ul",
)

/** Elements that show nothing by default, such as a closed dialog. */
export const hiddenElements = words("base datalist dialog link meta noscript script style template title")

/** Inline elements that show something of their own around the content, such as a box or a quotation mark. */
export const framedElements = words("audio button canvas iframe math meter object progress q select svg textarea video")
