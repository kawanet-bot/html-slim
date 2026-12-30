#!/usr/bin/env node

import type {Slim} from "html-slim"
import {slim} from "html-slim"
import type {ParseArgsOptionDescriptor, ParseArgsOptionsConfig} from "node:util"
import {parseArgs} from "node:util"

async function readStdin() {
    const chunks: string[] = []
    for await (const chunk of process.stdin) {
        chunks.push(chunk)
    }
    return chunks.join("")
}

;(async () => {
    const B = {type: "boolean"} as const
    const S = {type: "string"} as const

    const config: Record<Partial<keyof Slim.Options>, ParseArgsOptionDescriptor> = {
        script: B,
        ldJson: B,
        style: B,
        comment: B,
        tag: S,
        attr: S,
        className: S,
        selector: S,
        space: B,
        indent: S,
    }

    const options: ParseArgsOptionsConfig = {}

    Object.keys(config).forEach(key => {
        const desc = config[key as keyof typeof config]
        options[key] = desc
        if (desc.type === "boolean") {
            options[`keep-${key}`] = desc
        }
        const lower = key.toLowerCase()
        if (key !== lower) {
            options[lower] = desc
        }
    })

    const {values} = parseArgs({options})

    const params: Slim.Options = values

    Object.keys(values).forEach(key => {
        const name = key.replace(/^keep-/, "")
        if (name !== key) {
            const desc = options[key]
            if (desc?.type === "boolean") {
                type BooleanKeys<T> = {[K in keyof T]-?: T[K] extends boolean | undefined ? K : never}[keyof T]
                params[name as BooleanKeys<typeof params>] = !values[key]
                delete values[key]
            }
        }
    })

    if (values.ldjson != null) {
        params.ldJson = !!values.ldjson
        delete (params as any).ldjson
    }

    if (values.indent != null) {
        // slim() rejects anything but digits, and shows it as typed.
        params.indent = (/^\d+$/.test(values.indent as string) ? Number(values.indent) : values.indent) as number
    }

    const slimFn = slim(params)

    const input = await readStdin()

    const result = slimFn(input)

    process.stdout.write(result)
})()
