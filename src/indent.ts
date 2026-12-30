import type {ChildNode, Document, Element, NodeWithChildren, Text} from "domhandler"
import type {Slim} from "html-slim"
import {ElementType} from "htmlparser2"
import {blockElements, framedElements, hiddenElements, keepSpace} from "./elements.ts"

// The same limit as JSON.stringify().
const INDENT_MAX = 10

interface Flow {
    /** Whitespace before the node does not show. Unset when the node is hidden or floats. */
    before?: boolean

    /** Whitespace after the node does not show. Unset when the node is hidden or floats. */
    after?: boolean

    /** The node takes several lines. */
    multiline: boolean
}

const isText = (node: ChildNode): node is Text => (node.type === ElementType.Text)

// hidden="until-found" keeps the place of the element.
const isHidden = ({name, attribs}: Element): boolean => (hiddenElements.has(name) || attribs.popover != null ||
    (attribs.hidden != null && attribs.hidden.toLowerCase() !== "until-found"))

const isFloat = ({name, attribs}: Element): boolean => (name === "table" && /^(left|right)$/i.test(attribs.align ?? ""))

const createText = (data: string) => ({type: ElementType.Text, data} as Text)

/** The last `indent` wins, as the document is indented only once at the end. */
export const getIndent = (options: Slim.Options[]): number => {
    let result = 0
    for (const {indent} of options) {
        if (indent == null) continue
        if (!Number.isInteger(indent) || indent < 0 || indent > INDENT_MAX) {
            throw new RangeError(`indent must be an integer from 0 to ${INDENT_MAX}: ${indent}`)
        }
        result = indent
    }
    return result
}

/**
 * Indent the document in place.
 * Lines break only where whitespace does not show, or where the text already has a line break.
 */
export const indentDocument = (doc: Document, indent: number): void => {
    formatChildren(doc, "\n", "\n", " ".repeat(indent))
}

const formatNode = (node: ChildNode, newline: string, indent: string): Flow => {
    if (isText(node)) return {before: false, after: false, multiline: node.data.includes("\n")}
    if (node.type === ElementType.Comment) return {multiline: false}
    if (node.type === ElementType.Directive) return {before: true, after: true, multiline: true}

    const {name} = node as Element
    const flow = keepSpace.has(name) ? {multiline: false} : formatChildren(node, newline + indent, newline, indent)

    if (isHidden(node as Element) || isFloat(node as Element)) return {multiline: flow.multiline}
    if (blockElements.has(name)) return {before: true, after: true, multiline: true}
    if (framedElements.has(name)) return {before: false, after: false, multiline: flow.multiline}
    return flow
}

const formatChildren = (parent: NodeWithChildren, newline: string, lastNewline: string, indent: string): Flow => {
    const isRoot = parent.type === ElementType.Root
    const isBlock = isRoot || blockElements.has((parent as Element).name)
    const {nodes, spaces} = splitSpaces(parent.children, newline)
    const last = nodes.length

    // A plain loop uses less of the call stack than map() on deeply nested documents.
    const flows: Flow[] = []
    for (const node of nodes) flows.push(formatNode(node, newline, indent))

    // A line may break next to a block or at the edge of one, even with hidden nodes in between.
    const breakable: boolean[] = []
    let after = isBlock
    for (let i = 0; i < last; i++) {
        breakable[i] = after
        after = flows[i]!.after ?? after
    }
    breakable[last] = after

    let before = isBlock
    for (let i = last; i > 0; i--) {
        breakable[i] ||= before
        before = flows[i - 1]!.before ?? before
    }
    breakable[0] ||= before

    // A comment with a line break inside and no space around is there to keep its neighbors together.
    nodes.forEach((node, i) => {
        if (node.type === ElementType.Comment && node.data.includes("\n") && !spaces[i] && !spaces[i + 1]) {
            breakable[i] = breakable[i + 1] = false
        }
    })

    const multiline = flows.some(flow => flow.multiline) ||
        spaces.some((space, i) => space === "\n" && !breakable[i]) ||
        (isBlock && last > 0 && flows.every(flow => flow.before == null))

    const children: ChildNode[] = []
    spaces.forEach((space, i) => {
        if (breakable[i]) space = multiline ? "\n" : ""
        if (space === "\n") space = (i === last) ? lastNewline : newline
        if (isRoot) space = !i ? "" : (i === last) ? "\n" : space
        if (space) children.push(createText(space))
        if (i < last) children.push(nodes[i]!)
    })
    parent.children = children

    return {before, after, multiline}
}

/**
 * Take the whitespace around text out of the nodes: spaces[i] comes before nodes[i].
 * Each run becomes "\n" or " ", as some browsers drop a line break between CJK characters.
 */
const splitSpaces = (children: ChildNode[], newline: string) => {
    const nodes: ChildNode[] = []
    const spaces = [""]

    for (const node of joinTexts(children)) {
        if (isText(node)) {
            const data = node.data.replace(/[ \t\r\n]+/g, space => /[\r\n]/.test(space) ? "\n" : " ")
            const [, leading, body, trailing] = /^([ \n]?)(.*?)([ \n]?)$/s.exec(data)!
            spaces[nodes.length] ||= leading!
            if (!body) continue
            node.data = body.replace(/\n/g, newline)
            nodes.push(node)
            spaces.push(trailing!)
        } else {
            nodes.push(node)
            spaces.push("")
        }
    }

    return {nodes, spaces}
}

/** Text nodes become adjacent when a node between them is removed. */
const joinTexts = (children: ChildNode[]): ChildNode[] => {
    const result: ChildNode[] = []
    for (const child of children) {
        const prev = result.at(-1)
        if (prev && isText(prev) && isText(child)) {
            prev.data += child.data
        } else {
            result.push(child)
        }
    }
    return result
}
