export const $ = <T extends Element = HTMLElement>(sel: string): T => document.querySelector(sel) as T
export const svg = $('#plan') as unknown as SVGSVGElement