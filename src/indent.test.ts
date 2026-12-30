import {strict as assert} from "node:assert"
import {describe, it} from "node:test"
import {slim} from "./html-slim.ts"

const lines = (...array: string[]) => array.join("\n") + "\n"

describe("options.indent: number", () => {
    const indented = slim({indent: 2})

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Title</title></head>` +
        `<body><ul><li>one</li><li><b>two</b> three</li></ul></body></html>`

    const expected = lines(
        `<!DOCTYPE html>`,
        `<html>`,
        `  <head>`,
        `    <meta charset="utf-8">`,
        `    <title>Title</title>`,
        `  </head>`,
        `  <body>`,
        `    <ul>`,
        `      <li>one</li>`,
        `      <li><b>two</b> three</li>`,
        `    </ul>`,
        `  </body>`,
        `</html>`,
    )

    it("default", () => {
        assert.equal(slim()(html), html)
    })

    it("{indent: 0}", () => {
        assert.equal(slim({indent: 0})(html), html)
    })

    it("{indent: 2}", () => {
        assert.equal(indented(html), expected)
    })

    it("{indent: 1} to {indent: 10}", () => {
        for (let indent = 1; indent <= 10; indent++) {
            assert.equal(slim({indent})(html), expected.replaceAll("  ", " ".repeat(indent)))
        }
    })

    it("rejects other values", () => {
        for (const indent of [-1, 11, 1.5, NaN, Infinity, "2", "", true] as number[]) {
            assert.throws(() => slim({indent}), RangeError)
            assert.throws(() => slim([{indent}, {indent: 2}]), RangeError)
        }
    })

    it("gives the same result when applied twice", () => {
        assert.equal(indented(expected), expected)
    })

    it("{indent: 2, space: false}", () => {
        assert.equal(slim({indent: 2, space: false})(html.replaceAll("><", ">\n\n \t<")), expected)
    })

    it("applies to the final result with an array of options", () => {
        assert.equal(slim([{indent: 2}, {selector: "ul"}])(`<div><p>a</p><ul></ul></div>`), lines(`<div>`, `  <p>a</p>`, `</div>`))
        assert.equal(slim([{selector: "ul"}, {indent: 2}])(`<div><p>a</p><ul></ul></div>`), lines(`<div>`, `  <p>a</p>`, `</div>`))
    })

    it("uses the last one in an array of options", () => {
        assert.equal(slim([{indent: 4}, {indent: 2}])(html), expected)
        assert.equal(slim([{indent: 2}, {indent: undefined}])(html), expected)
        assert.equal(slim([{indent: 2}, {indent: 0}])(html), html)
    })

    it("empty input", () => {
        assert.equal(indented(``), ``)
        assert.equal(indented(` \n `), ``)
    })

    it("fragment without a block", () => {
        assert.equal(indented(`one <b>two</b>`), `one <b>two</b>\n`)
    })
})

describe("indent: whitespace that shows", () => {
    const indented = slim({indent: 2})

    const unchanged = (html: string) => assert.equal(indented(html), html + "\n")

    it("adds none between inline elements", () => {
        unchanged(`<p>a<b>b</b><i>c</i> <u>d</u>e</p>`)
        unchanged(`<p><img src="a.png"><img src="b.png"></p>`)
    })

    it("adds none around a framed element with blocks inside", () => {
        assert.equal(indented(`<p>a<select><option>1</option></select>b</p>`), lines(
            `<p>`,
            `  a<select>`,
            `    <option>1</option>`,
            `  </select>b`,
            `</p>`,
        ))
        assert.equal(indented(`<div>a<q><p>1</p></q>b</div>`), lines(
            `<div>`,
            `  a<q>`,
            `    <p>1</p>`,
            `  </q>b`,
            `</div>`,
        ))
    })

    it("adds none around a hidden element with blocks inside", () => {
        assert.equal(indented(`<p>a<template><div>x</div></template>b</p>`), lines(
            `<p>`,
            `  a<template>`,
            `    <div>x</div>`,
            `  </template>b`,
            `</p>`,
        ))
    })

    it("adds none around a block that takes no place in the text", () => {
        for (const block of [
            `<div hidden>x</div>`,
            `<section hidden=""><p>x</p></section>`,
            `<div popover>x</div>`,
            `<table align="left"><tr><td>x</td></tr></table>`,
            `<table align="RIGHT"><tr><td>x</td></tr></table>`,
        ]) {
            assert.match(indented(`<div>a${block}b</div>`), /a<[^]*>b/)
            assert.match(indented(`<div>a ${block}b</div>`), /a <[^]*>b/)
            assert.match(indented(`<div>a${block} b</div>`), /a<[^]*> b/)
        }
    })

    it("keeps a line break in text", () => {
        assert.equal(indented(`<p>one\ntwo <b>three</b>\n<i>four</i></p>`), lines(
            `<p>`,
            `  one`,
            `  two <b>three</b>`,
            `  <i>four</i>`,
            `</p>`,
        ))
    })

    it("keeps full-width spaces (U+3000)", () => {
        unchanged(`\u3000one`)
        unchanged(`<p>\u3000one\u3000<b>two</b>\u3000</p>`)
    })

    it("keeps the content of <pre>, <textarea>, <script> and <style>", () => {
        const indentOnly = slim({indent: 2, space: false})
        const unchanged = (html: string) => assert.equal(indentOnly(html), html + "\n")

        unchanged(`<pre>\n  a\n    <b>b\n  c</b>\n\n</pre>`)
        unchanged(`<p><textarea>\n  a\n    b\n\n</textarea></p>`)
        unchanged(`<script>\n  if (a) {\n    b\n  }\n\n</script>`)
        unchanged(`<style>\n  p {\n    margin: 0;\n  }\n\n</style>`)
    })
})

describe("indent: whitespace that does not show", () => {
    const indented = slim({indent: 2})

    const unchanged = (html: string) => assert.equal(indented(html), html + "\n")

    it("removes spaces at the edges of a block", () => {
        assert.equal(indented(`<p> <b>a</b> </p>`), `<p><b>a</b></p>\n`)
        assert.equal(indented(`<div> </div>`), `<div></div>\n`)
    })

    it("breaks lines between text and a block", () => {
        assert.equal(indented(`<div>a <p>b</p> c</div>`), lines(`<div>`, `  a`, `  <p>b</p>`, `  c`, `</div>`))
    })

    it("breaks lines around an inline element with a block at its edge", () => {
        assert.equal(indented(`<div><a href="#"><div>a</div></a><a href="#"><div>b</div></a></div>`), lines(
            `<div>`,
            `  <a href="#">`,
            `    <div>a</div>`,
            `  </a>`,
            `  <a href="#">`,
            `    <div>b</div>`,
            `  </a>`,
            `</div>`,
        ))
    })

    it("breaks lines between hidden elements next to a block", () => {
        assert.equal(indented(`<body><a href="#">a</a><div>b</div><script>1</script><script>2</script></body>`), lines(
            `<body>`,
            `  <a href="#">a</a>`,
            `  <div>b</div>`,
            `  <script>1</script>`,
            `  <script>2</script>`,
            `</body>`,
        ))
    })

    it("breaks lines around hidden=\"until-found\" as usual", () => {
        assert.equal(indented(`<div>a<div hidden="until-found">b</div>c</div>`), lines(
            `<div>`,
            `  a`,
            `  <div hidden="until-found">b</div>`,
            `  c`,
            `</div>`,
        ))
        unchanged(`<p>a<b hidden="until-found">b</b>c</p>`)
    })

    it("breaks lines around a hidden block next to another block", () => {
        assert.equal(indented(`<div><p>a</p><div hidden>b</div>c</div>`), lines(
            `<div>`,
            `  <p>a</p>`,
            `  <div hidden>b</div>`,
            `  c`,
            `</div>`,
        ))
    })

    it("leaves no blank line in place of removed nodes", () => {
        assert.equal(indented(`<div>\n<!-- a -->\n<p>b</p>\n<!-- c -->\n</div>`), lines(`<div>`, `  <p>b</p>`, `</div>`))
        assert.equal(slim({indent: 2, space: false})(`<p>a <!-- b --> c</p>`), `<p>a c</p>\n`)
    })
})

describe("indent: comments", () => {
    const indented = slim({indent: 2, comment: false})

    it("puts a comment on its own line", () => {
        assert.equal(indented(`<div><!-- a --><p>b</p></div>`), lines(`<div>`, `  <!-- a -->`, `  <p>b</p>`, `</div>`))
        assert.equal(indented(`<div>\n<!--\na\n-->\n<p>b</p></div>`), lines(`<div>`, `  <!--\na\n-->`, `  <p>b</p>`, `</div>`))
    })

    it("adds no space around a comment that joins two tags", () => {
        assert.equal(indented(`<div><p>a</p><!--\n--><p>b</p></div>`), lines(`<div>`, `  <p>a</p><!--\n--><p>b</p>`, `</div>`))
    })
})
