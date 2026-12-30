import {strict as assert} from "node:assert"
import {describe, it} from "node:test"
import {slim} from "./html-slim.ts"

// Mirror html-slim's whitespace handling: only ASCII [ \t\r\n] count as space.
// Using \s would also match U+3000 and break comparisons when full-width
// spaces appear in the expected output.
const noSpace = (html: string) => html
    .replace(/>[ \t\r\n]*[\r\n][ \t\r\n]*</g, ">\n<")
    .replace(/^[ \t\r\n]+(<)/mg, "$1")
    .replace(/^[ \t\r\n]*[\r\n]/, "")
    .replace(/ +$/, "")

{
    describe('options.script: boolean', () => {
        // language=HTML
        const html = `
            <p style="color: blue;" onclick="alert(true)">Some text</p>
            <script>
                alert('kept');
            </script>
            <style>
                p {
                    display: none;
                }
            </style>
        `

        // language=HTML
        const slimmed = `
            <p style="color: blue;">Some text</p>
            <style>
                p {
                    display: none;
                }
            </style>
        `.trimStart().replace(/^ +(<|$)/mg, "$1")

        it('default', () => {
            assert.equal(slim({script: false})(html), noSpace(html))
        })

        it('{script: true}', () => {
            assert.equal(slim({script: true})(html), slimmed)
        })

        it('{script: false}', () => {
            assert.equal(slim({script: false})(html), noSpace(html))
        })
    })

    describe('options.style: boolean', () => {
        // language=HTML
        const html = `
            <p style="color: blue;" onclick="alert(true)">Some text</p>
            <script>
                alert('removed');
            </script>
            <style>
                p {
                    display: block;
                }
            </style>
        `

        // language=HTML
        const slimmed = `
            <p onclick="alert(true)">Some text</p>
            <script>
                alert('removed');
            </script>
        `.trimStart().replace(/^ +(<|$)/mg, "$1")

        it('default', () => {
            assert.equal(slim()(html), noSpace(html))
        })

        it('{style: true}', () => {
            assert.equal(slim({style: true})(html), slimmed)
        })

        it('{style: false}', () => {
            assert.equal(slim({style: false})(html), noSpace(html))
        })
    })

    describe('options.comment: boolean', () => {
        // language=HTML
        const html = `
            <!-- this is the first comment -->
            <p>Some text</p>
            <!-- this is the last comment -->
        `

        it('default', () => {
            const expected = '<p>Some text</p>\n'
            assert.equal(slim()(html), expected)
        })

        it('{comment: true}', () => {
            const expected = '<p>Some text</p>\n'
            assert.equal(slim({comment: true})(html), expected)
        })

        it('{comment: false}', () => {
            const expected = noSpace(html)
            assert.equal(slim({comment: false})(html), expected)
        })
    })

    describe('options.tag: RegExp, selector: string', () => {
        // language=HTML
        const html = `
            <div>
                <custom-element>This should be removed</custom-element>
                <span>This should be kept</span>
                <another-one>This also removed</another-one>
            </div>
        `

        const expected = '<div>\n<span>This should be kept</span>\n</div>\n'

        it('{tag: /regexp/}', () => {
            assert.equal(slim({tag: /^(custom-element|another-one)$/})(html), expected)
        })

        it('{tag: "regexp"}', () => {
            assert.equal(slim({tag: "^(custom-element|another-one)$"})(html), expected)
        })

        it('{selector: "selector"}', () => {
            assert.equal(slim({selector: "custom-element, another-one"})(html), expected)
        })
    })

    describe('options.attr: RegExp', () => {
        // language=HTML
        const html = `
            <div data-v-12345="some-value" id="app" class="container">
                <p data-rcs-id="abc">Hello</p>
                <span data-test="no-match">World</span>
            </div>
        `

        const expected = '<div id="app" class="container">\n<p>Hello</p>\n<span data-test="no-match">World</span>\n</div>\n'

        it('{attr: /regexp/}', () => {
            assert.equal(slim({attr: /^data-v-|^data-rcs/})(html), expected)
        })

        it('{attr: "regexp"}', () => {
            assert.equal(slim({attr: "^data-v-|^data-rcs"})(html), expected)
        })
    })

    describe('options.className: RegExp', () => {
        // language=HTML
        const html = `
            <div class=" foo _bar __buz "></div>
        `

        // removes the attribute when all class tokens are removed
        it('{className: /^(\\w+)$/}', () => {
            assert.equal(slim({className: /^(\w+)$/})(html), `<div></div>\n`)
        })

        it('{className: /^(_\\w+)$/}', () => {
            assert.equal(slim({className: /^(_\w+)$/})(html), `<div class="foo"></div>\n`)
        })

        it('{className: /^(__\\w+)$/}', () => {
            assert.equal(slim({className: /^(__\w+)$/})(html), `<div class="foo _bar"></div>\n`)
        })

        // preserves the attribute when no class tokens match
        it('{className: /^x-/}', () => {
            assert.equal(slim({className: /^x-/})(html), `<div class=" foo _bar __buz "></div>\n`)
        })

        // removes the attribute when the value has no meaningful tokens, even if
        // the className regex matches nothing in particular.
        it('removes empty class=""', () => {
            assert.equal(slim({className: /^x-/})(`<div class=""></div>`), `<div></div>`)
        })

        it('removes class with only ASCII whitespace', () => {
            assert.equal(slim({className: /^x-/})(`<div class="   "></div>`), `<div></div>`)
        })
    })

    describe('options.ldJson: boolean', () => {
        // language=HTML
        const html = `
            <div>
                <script>[]</script>
                <script type="application/ld+json">{"@type": "Thing"}</script>
            </div>
        `

        it('default', () => {
            const expected = noSpace(html)
            assert.equal(slim()(html), expected)
        })

        it('with {script: true, ldJson: true}', () => {
            const expected = '<div></div>\n'
            assert.equal(slim({script: true, ldJson: true})(html), expected)
        })

        it('with {script: true, ldJson: false}', () => {
            const expected = '<div>\n<script type="application/ld+json">{"@type": "Thing"}</script>\n</div>\n'
            assert.equal(slim({script: true, ldJson: false})(html), expected)
        })

        it('with {script: false, ldJson: true}', () => {
            const expected = '<div>\n<script>[]</script>\n</div>\n'
            assert.equal(slim({script: false, ldJson: true})(html), expected)
        })

        it('with {script: false, ldJson: false}', () => {
            const expected = noSpace(html)
            assert.equal(slim({script: false, ldJson: false})(html), expected)
        })
    })

    describe('<link rel="stylesheet">', () => {
        // language=HTML
        const html = `
            <head>
                <link rel="stylesheet" href="style.css">
            </head>
        `

        it('default', () => {
            const expected = noSpace(html)
            assert.equal(slim()(html), expected)
        })

        it('{style: true}', () => {
            const expected = '<head></head>\n'
            assert.equal(slim({style: true})(html), expected)
        })

        it('{style: false}', () => {
            const expected = noSpace(html)
            assert.equal(slim({style: false})(html), expected)
        })
    })

    describe('<link rel="preload">', () => {
        // language=HTML
        const html = `
            <head>
                <link rel="preload" href="style.css" as="style">
                <link rel="preload" href="main.js" as="script">
                <link rel="modulepreload" href="module.js">
            </head>
        `

        it('default', () => {
            const expected = noSpace(html)
            assert.equal(slim()(html), expected)
        })

        it('{style: true, script: true}', () => {
            const expected = '<head></head>\n'
            assert.equal(slim({style: true, script: true})(html), expected)
        })

        it('{style: true, script: false}', () => {
            const expected = '<head>\n<link rel="preload" href="main.js" as="script">\n<link rel="modulepreload" href="module.js">\n</head>\n'
            assert.equal(slim({style: true, script: false})(html), expected)
        })

        it('{style: false, script: true}', () => {
            const expected = '<head>\n<link rel="preload" href="style.css" as="style">\n</head>\n'
            assert.equal(slim({style: false, script: true})(html), expected)
        })

        it('{style: false, script: false}', () => {
            const expected = noSpace(html)
            assert.equal(slim({style: false, script: false})(html), expected)
        })
    })

    describe('options.selector: string', () => {
        // language=HTML
        const html = `
            <body>
            <header>Foo</header>
            <main>
                <header>Bar</header>
            </main>
            </body>
        `

        it('header', () => {
            const expected = `<body>\n<main></main>\n</body>\n`
            assert.equal(slim({selector: "header"})(html), expected)
        })

        it('body > header', () => {
            const expected = `<body>\n<main>\n<header>Bar</header>\n</main>\n</body>\n`
            assert.equal(slim({selector: "body > header"})(html), expected)
        })

        it('main > header', () => {
            const expected = `<body>\n<header>Foo</header>\n<main></main>\n</body>\n`
            assert.equal(slim({selector: "main > header"})(html), expected)
        })
    })

    describe('options.space: boolean', () => {
        // language=HTML
        const html = `
            <ul>
                <li>first</li>
                <li>
                    second
                </li>
                <li></li>
            </ul>
        `

        it('default', () => {
            const expected = `<ul>\n<li>first</li>\n<li>\nsecond\n</li>\n<li></li>\n</ul>\n`
            assert.equal(slim()(html), expected)
        })

        it('{space: true}', () => {
            const expected = `<ul>\n<li>first</li>\n<li>\nsecond\n</li>\n<li></li>\n</ul>\n`
            assert.equal(slim({space: true})(html), expected)
        })

        it('{space: false}', () => {
            assert.equal(slim({space: false})(html), html)
        })
    })

    describe('whitespace in <pre>', () => {
        const unchanged = (html: string) => assert.equal(slim()(html), html)

        it('nested element', () => {
            unchanged(`<pre><code>if (a) {\n    b\n\n    c\n}</code></pre>`)
        })

        it('text before and after an element', () => {
            unchanged(`<pre>if (a) {\n    <b>b</b>\n    <i>c</i>  d\n}</pre>`)
        })

        it('element with whitespace only', () => {
            unchanged(`<pre><b>a</b>\n<i>    </i><b>b</b></pre>`)
        })

        it('text around a removed comment', () => {
            assert.equal(slim()(`<pre>a\n  <!-- x -->\n  <b>b</b></pre>`), `<pre>a\n  \n  <b>b</b></pre>`)
        })

        it('blank lines at the end', () => {
            assert.equal(slim()(`<pre>a\n  b\n  \n\n</pre>`), `<pre>a\n  b\n</pre>`)
        })

        it('outside of <pre>', () => {
            assert.equal(slim()(`<div><pre><b>\n  a</b></pre>\n  <b>  b</b></div>`), `<div><pre><b>\n  a</b></pre>\n<b> b</b></div>`)
        })
    })

    describe('encodeEntities', () => {
        // language=HTML
        const html = `&lt;span&gt;ＵＴＦ８&lt;/span&gt;`

        it('default', () => {
            assert.equal(slim()(html), html)
        })
    })

    describe('multiple options', () => {
        it(`[{attr: /^data-v-/}, {className: /^_/}, {script: true}]`, () => {
            // language=HTML
            const html = `
                <div data-v-12345="some-value" class=" foo _bar ">
                    <!-- a comment -->
                    <p style="color: blue;" onclick="alert(true)">Some text</p>
                </div>
            `

            const fn = slim([
                {attr: /^data-v-/},
                {className: /^_/},
                {script: true},
            ])

            const expected = `<div class="foo">\n<p style="color: blue;">Some text</p>\n</div>\n`

            assert.equal(fn(html), expected)
        })
    })
    describe('full-width space (U+3000)', () => {
        // html-slim treats U+3000 as a visible character, not whitespace to collapse.

        it('preserves U+3000 between sibling tags', () => {
            // a full-width space between siblings survives collapsing of newlines/indent
            const html = `\n    <div>\n        <span>foo</span>\u3000<span>bar</span>\n    </div>\n`
            const expected = `<div>\n<span>foo</span>\u3000<span>bar</span>\n</div>\n`
            assert.equal(slim()(html), expected)
        })

        it('preserves U+3000 inside text content', () => {
            // a full-width space between words inside a tag is kept as-is
            const html = `\n    <p>foo\u3000bar</p>\n`
            const expected = `<p>foo\u3000bar</p>\n`
            assert.equal(slim()(html), expected)
        })

        it('preserves U+3000 used as indent', () => {
            // a leading full-width space is not stripped, unlike ASCII spaces
            const html = `\n    <p>\n        \u3000Japanese indent\n    </p>\n`
            const expected = `<p>\n\u3000Japanese indent\n</p>\n`
            assert.equal(slim()(html), expected)
        })

        it('preserves U+3000-only text node', () => {
            // a text node containing only U+3000 is not treated as blank
            const html = `<div>\u3000</div>`
            const expected = `<div>\u3000</div>`
            assert.equal(slim()(html), expected)
        })

        it('preserves U+3000 in class attribute as a class name', () => {
            // class tokens split on ASCII whitespace only; "foo\u3000bar" is one token
            const html = `\n    <div class="foo\u3000bar baz"></div>\n`
            // two tokens "foo\u3000bar" and "baz"; neither matches className regex
            const expected = `<div class="foo\u3000bar baz"></div>\n`
            assert.equal(slim({className: /^x-/})(html), expected)
        })
    })

    describe('empty option', () => {
        // language=HTML
        const html = `
            <div>
                <!-- a comment -->
            </div>
        `

        const expected = `<div></div>\n`

        it(`[]`, () => {
            assert.equal(slim([])(html), expected)
        })

        it(`{}`, () => {
            assert.equal(slim({})(html), expected)
        })

        it(`null`, () => {
            assert.equal(slim(null as any)(html), expected)
        })

        it(`undefined`, () => {
            assert.equal(slim(undefined)(html), expected)
        })
    })

    describe('text around removed nodes', () => {
        // Sibling text nodes only become adjacent after a node between them is
        // removed, and the join that merges them runs only while whitespace
        // removal is enabled.
        it('comment between text', () => {
            assert.equal(slim()(`<div>A<!--x-->B</div>`), `<div>AB</div>`)
        })

        it('consecutive comments between text', () => {
            assert.equal(slim()(`<div>A<!--x--><!--y-->B</div>`), `<div>AB</div>`)
        })

        it('several comments between text', () => {
            assert.equal(slim()(`<div>A<!--x-->B<!--y-->C</div>`), `<div>ABC</div>`)
        })

        it('spaces around the removed node collapse to one', () => {
            assert.equal(slim()(`<p>Hello <!-- greeting --> world</p>`), `<p>Hello world</p>`)
            assert.equal(slim()(`<li>foo <!-- s --> bar <!-- s --> baz</li>`), `<li>foo bar baz</li>`)
        })

        it('{tag}', () => {
            assert.equal(slim({tag: '^em$'})(`<div>A<em>x</em>B</div>`), `<div>AB</div>`)
        })

        it('{script: true}', () => {
            assert.equal(slim({script: true})(`<div>A<script>v</script>B</div>`), `<div>AB</div>`)
        })

        it('{space: false} preserves whitespace around the removed node', () => {
            const html = `<div>\n  A\n  <!--x-->\n  B\n</div>`
            const expected = `<div>\n  A\n  \n  B\n</div>`
            assert.equal(slim({space: false})(html), expected)
        })
    })

    describe('sibling links after removal', () => {
        // Removal compacts the children array and rebuilds prev/next links;
        // these guard the boundaries and runs of that rebuild.
        it('removal at both edges', () => {
            assert.equal(slim()(`<div><!--x-->A<!--y--></div>`), `<div>A</div>`)
        })

        it('all children removed', () => {
            assert.equal(slim()(`<div><!--x--><!--y--></div>`), `<div></div>`)
        })

        it('a run of consecutive removals', () => {
            assert.equal(slim()(`<div>A<!--x--><!--y--><!--z-->B</div>`), `<div>AB</div>`)
        })

        it('links rebuilt by one pass are read by the next', () => {
            // the second transformer joins across a text node emptied by the first
            const fn = slim([{}, {tag: "^em$"}])
            assert.equal(fn(`<div>A<!--x-->B<em>y</em>C</div>`), `<div>ABC</div>`)
        })

        it('many comments between text', () => {
            const n = 1000
            const html = `<div>${`A<!-- c -->`.repeat(n)}</div>`
            assert.equal(slim()(html), `<div>${`A`.repeat(n)}</div>`)
        })

        it('many comments between elements', () => {
            const n = 1000
            const html = `<div>${`<!-- c --><span>x</span>`.repeat(n)}</div>`
            assert.equal(slim()(html), `<div>${`<span>x</span>`.repeat(n)}</div>`)
        })
    })
}
