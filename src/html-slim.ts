import {compile} from "css-select"
import {render} from "dom-serializer"
import type {ChildNode, Comment, Document, Element, Node, NodeWithChildren, Text} from "domhandler"
import type * as declared from "html-slim"
import {parseDocument} from "htmlparser2"
import {keepSpace} from "./elements.ts"
import {getIndent, indentDocument} from "./indent.ts"

const isElement = (node: Node): node is Element => (node.nodeType === 1)
const isText = (node: Node): node is Text => (node.nodeType === 3)
const isComment = (node: Node): node is Comment => (node.nodeType === 8)
const isNodeWithChildren = (node: Node): node is NodeWithChildren => (!!(node as NodeWithChildren).children)

const isLink = (node: Element): boolean => (node.name === "link")
const isPreload = (node: Element): boolean => (isLink(node) && node.attribs.rel?.toLowerCase() === "preload")
const isModulepreload = (node: Element): boolean => (isLink(node) && node.attribs.rel?.toLowerCase() === "modulepreload")

const isScript = (node: Element): boolean => (node.name === "script")
const isLdJson = (node: Element): boolean => (node.attribs.type?.split(";")[0]?.toLowerCase() === "application/ld+json")
const isPreloadScript = (node: Element): boolean => (isPreload(node) && node.attribs.as?.toLowerCase() === "script")

const isStyle = (node: Element): boolean => (node.name === "style")
const isLinkStylesheet = (node: Element): boolean => (isLink(node) && node.attribs.rel?.toLowerCase() === "stylesheet")
const isPreloadStyle = (node: Element): boolean => (isPreload(node) && node.attribs.as?.toLowerCase() === "style")

type Testable = {test(name: string): boolean}

const toTestable = (v: string | Testable | undefined): Testable | undefined => {
    if (!v) return
    if ("string" === typeof v) {
        return new RegExp(v, "i")
    } else {
        return v
    }
}

export const slim: typeof declared.slim = (option) => {
    const options = Array.isArray(option) ? option.length ? option : [{}] : [option || {}]
    const transformers = options.map(getTransformFn)

    // Any later transform would collapse the indentation, so this one goes last.
    const indent = getIndent(options)
    if (indent) transformers.push(doc => indentDocument(doc, indent))

    return (input) => {
        const doc = parseDocument(input)

        transformers.forEach(fn => fn(doc))

        return render(doc, {encodeEntities: "utf8"})
    }
}

const getTransformFn = (options: declared.Slim.Options) => {
    const attrIdx: Record<string, boolean> = {}
    const removeLdJson = !!options.ldJson
    const removeComment = (options.comment !== false)
    const tagRE = toTestable(options.tag)
    const attrRE = toTestable(options.attr)
    const classRE = toTestable(options.className)
    const removeScript = !!options.script
    const eventRE = removeScript && /^on\w+$/i
    const removeStyle = attrIdx.style = !!options.style
    const selector = options.selector
    const selectFn = selector && compile(selector)
    const removeSpace = (options.space !== false)

    return (doc: Document): void => {
        slimNode(doc)

        if (removeSpace) {
            const first = doc.children[0]
            if (first && isText(first)) {
                first.data = first.data.replace(/^[ \t\r\n]*[\r\n]/, "")
            }
        }
    }

    function slimAttr(node: Element) {
        const {attribs} = node

        Object.keys(attribs).forEach(key => {
            if (attrIdx[key] || (eventRE && eventRE.test(key)) || (attrRE && attrRE.test(key))) {
                delete attribs[key]
            } else if (classRE && /^class$/.test(key)) {
                // String.prototype.trim() strips Unicode whitespace including U+3000,
                // so split on ASCII whitespace and discard empty tokens manually.
                // An empty token array still falls through to the delete branch so
                // that class="" and class="   " are removed, matching prior behavior.
                const array = attribs[key]?.split?.(/[ \t\r\n]+/)?.filter(v => v)
                if (array) {
                    const filtered = array.filter(v => !classRE.test(v))
                    if (!filtered.length) {
                        delete attribs[key]
                    } else if (filtered.length !== array.length) {
                        attribs[key] = filtered.join(" ")
                    }
                }
            }
        })
    }

    function slimNode(node: NodeWithChildren, inKeepSpace = false): void {
        const {children} = node
        const isKeepSpace = inKeepSpace || keepSpace.has((node as Element).name)
        const deleting: number[] = []

        /**
         * detect elements to be deleted
         */
        for (let i = 0; i < children.length; i++) {
            const child = children[i]!

            if ((isElement(child) &&
                ((selectFn && selectFn(child)) ||
                    (tagRE && tagRE.test(child.tagName)) ||
                    (isScript(child) && (isLdJson(child) ? removeLdJson : removeScript)) ||
                    (removeScript && (isPreloadScript(child) || isModulepreload(child))) ||
                    (removeStyle && (isStyle(child) || isLinkStylesheet(child) || isPreloadStyle(child))))) ||
                (removeComment && isComment(child))) {
                deleting.push(i)
            } else if (isNodeWithChildren(child)) {
                slimNode(child, isKeepSpace) // recursive call
            }
        }

        /**
         * delete elements. A splice per node costs O(remaining siblings),
         * which turns comment-heavy documents quadratic. Compact the
         * survivors in one pass instead, rebuilding their sibling links.
         */
        if (deleting.length) {
            let w = 0
            let d = 0
            let prev: ChildNode | null = null
            for (let i = 0; i < children.length; i++) {
                if (deleting[d] === i) {
                    d++
                    continue
                }
                const child = children[i]!
                child.prev = prev
                child.next = null
                if (prev) prev.next = child
                prev = child
                children[w++] = child
            }
            children.length = w
        }

        if (removeSpace) {
            let others = 0

            for (let i = 0; i < children.length; i++) {
                const child = children[i]!

                if (isText(child)) {
                    /**
                     * join text nodes. Siblings become adjacent only after a
                     * node between them is removed, so join in document order.
                     */
                    let next: ChildNode | null = child
                    while ((next = next.next) && isText(next)) {
                        child.data = child.data + next.data
                        next.data = ""
                        i++ // skip the emptied node: revisiting it would rescan the run
                    }

                    /**
                     * delete spaces
                     */
                    if (isKeepSpace) {
                        // only the very end of the outermost element is free to shrink
                        if (!inKeepSpace && !next) {
                            child.data = child.data.replace(/[ \t\r\n]*[\r\n][ \t\r\n]*$/g, "\n")
                        }
                    } else {
                        child.data = child.data
                            .replace(/[ \t\r\n]*[\r\n][ \t\r\n]*/g, "\n")
                            .replace(/[ \t]{2,}/g, " ")
                    }
                } else {
                    others++
                }
            }

            /**
             * delete leading spaces
             */
            if (!others && !inKeepSpace) {
                const first = children[0]
                if (first && isText(first) && first.data !== "" && !/[^ \t\r\n]/.test(first.data)) {
                    first.data = ""
                }
            }
        }

        if (isElement(node)) {
            slimAttr(node)
        }
    }
}
