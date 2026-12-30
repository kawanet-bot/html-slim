const words = (names: string): Set<string> => new Set(names.split(" "))

/** Elements whose whitespace is part of the content. */
export const keepSpace = words("pre script style textarea")
