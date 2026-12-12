import type { Landscape } from './landscape'
import { makeScreen, mono, sans, type eye } from './screens'
import type { Inscription, Page } from './records'
import { hash, randomSource } from './seed'

type Pen = CanvasRenderingContext2D
const serif = 'Georgia,serif'
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

function font(c: Pen, size: number, family: string) {
    c.font = `500 ${size}px ${family}`
}
function stamp(
    c: Pen,
    text: string,
    x: number,
    y: number,
    width: number,
    size: number,
    ink: string,
    family = mono,
    align: CanvasTextAlign = 'left'
) {
    font(c, size, family)
    c.fillStyle = ink
    c.textAlign = align
    c.fillText(text, x, y, width)
}
function stroke(c: Pen, x: number, y: number, w: number, h: number, ink: string) {
    c.fillStyle = ink
    c.fillRect(x, y, w, h)
}
function ellipse(c: Pen, x: number, y: number, r: number, fill: string) {
    c.fillStyle = fill
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
}
function barcode(c: Pen, x: number, y: number, w: number, h: number, seed: number) {
    const random = randomSource(seed)
    for (let i = 0; i < w - 8;) {
        const bar = 1 + Math.floor(random() * 6)
        stroke(c, x + i, y, bar, h, '#28202a')
        i += bar + 2 + Math.floor(5 * random())
    }
}

interface PrintArea {
    left: number
    right: number
    top: number
    bottom: number
    ink: string
    body: string
    family: string
    center?: boolean
}

function ticket(c: Pen, label: Inscription, seed: number, h: number, number: string): PrintArea {
    const red = '#a83527',
        black = '#2d1c20'
    c.beginPath()
    c.roundRect(5, 5, 990, h - 10, 16)
    c.clip()
    stroke(c, 0, 0, 1000, h, '#f5dda8')
    for (let j = 0; j < 36; j++) {
        c.strokeStyle = '#ac5b2b21'
        c.lineWidth = 2
        c.beginPath()
        for (let i = 0; i <= 995; i += 6) c.lineTo(i, 20 + j * 23 + Math.cos(i * 0.031 + j * 0.21) * 22)
        c.stroke()
    }
    stroke(c, 5, 35, 990, 78, red)
    stamp(c, '⓪   Night railway', 46, 91, 444, 46, '#ffeabe', serif)
    stamp(c, label.time, 785, 92, 222, 47, '#ffeabe', mono, 'right')
    stroke(c, 818, 4, 3, h - 8, black)
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < h; i += 17) ellipse(c, 819, i, 4, black)
    for (let i = 0; i < 2; i++) {
        ellipse(c, 820, h * i, 24, black)
        ellipse(c, i * 1000, h * 0.5, 19, black)
    }
    c.globalCompositeOperation = 'source-over'
    c.save()
    c.translate(881, h - 42)
    c.rotate(-Math.PI / 2)
    stamp(c, String(seed).padStart(10, '0'), 3, 0, h - 188, 39, black)
    barcode(c, 0, 19, h - 188, 64, seed)
    c.restore()
    stamp(c, label.project, 48, 172, 417, 36, black, sans)
    stamp(c, label.kind, 785, 172, 294, 33, red, mono, 'right')
    stroke(c, 48, 195, 724, 2, black)
    stroke(c, 48, h - 98, 724, 2, black)
    stamp(c, label.date, 48, h - 44, 362, 30, black)
    stamp(c, label.author, 438, h - 44, 206, 29, black, sans)
    stamp(c, number, 778, h - 44, 126, 29, red, mono, 'right')
    stamp(c, '07', 912, 94, 111, 54, '#f9daab', mono, 'center')
    return { left: 49, right: 775, top: 223, bottom: h - 109, ink: black, body: '#4a3832', family: sans }
}

function telephone(c: Pen, label: Inscription, seed: number, h: number, number: string): PrintArea {
    const green = '#94ffd2'
    const random = randomSource(seed)
    const glow = c.createRadialGradient(500, h / 2, 7, 500, h / 2, 493)
    glow.addColorStop(0, '#000e16ee')
    glow.addColorStop(1, '#010b1700')
    c.fillStyle = glow
    c.fillRect(0, 0, 1000, h)
    c.shadowColor = '#00080a'
    c.shadowBlur = 9
    stamp(c, [label.kind, label.time].filter(Boolean).join('   /   '), 500, 67, 865, 32, green, mono, 'center')
    for (let x = 74; x < 923; x += 6) {
        const a = (1 - Math.cos(((x - 72) / 850) * 2 * Math.PI)) * 0.5
        const v = 1.7 + random() * 54 * a * (0.49 + 0.45 * Math.cos(x * 0.054))
        stroke(c, x, 142 - v, 3.5, 2 * v, green)
    }
    stamp(c, label.project, 500, h - 115, 769, 39, green, sans, 'center')
    stamp(
        c,
        [label.date, label.author, number].filter(Boolean).join('  ·  '),
        500,
        h - 55,
        824,
        29,
        '#cee9dd',
        mono,
        'center'
    )
    return {
        left: 80,
        right: 920,
        top: 210,
        bottom: h - 161,
        ink: '#fffee7',
        body: '#ebfff5',
        family: serif,
        center: true
    }
}

function porthole(c: Pen, label: Inscription, seed: number, h: number, number: string): PrintArea {
    const pale = '#c5ffed',
        center = h / 2
    for (const [radius, ink] of [
        [499, '#29192c'],
        [489, '#ca9166'],
        [477, '#74493d'],
        [435, '#e6b97b'],
        [427, '#213342'],
        [419, '#061b35']
    ] as const)
        ellipse(c, 500, center, radius, ink)
    for (let i = 0; i < 48; i++) {
        const a = (i * Math.PI) / 24
        const x = 500 + 457 * Math.cos(a),
            y = center + 457 * Math.sin(a)
        if (i % 4 === 0) {
            ellipse(c, x, y, 17, '#2b2930')
            ellipse(c, x - 3, y - 3, 13, '#e1b785')
        } else ellipse(c, x, y, 4, '#dba875')
    }
    const water = c.createRadialGradient(490, center, 120, 493, center, 416)
    water.addColorStop(0, '#09243f')
    water.addColorStop(0.82, '#104566')
    water.addColorStop(1, '#4ab5b1')
    c.fillStyle = water
    c.beginPath()
    c.arc(500, center, 416, 0, Math.PI * 2)
    c.fill()
    c.clip()
    const random = randomSource(seed)
    for (let i = 0; i < 245; i++) {
        c.strokeStyle = '#8df1f533'
        c.lineWidth = 1.85
        c.beginPath()
        c.arc(random() * 1000, random() * 1000, random() ** 4 * 26 + 0.89, 0, Math.PI * 2)
        c.stroke()
    }
    c.strokeStyle = '#adfff2'
    c.lineWidth = 8
    c.beginPath()
    c.arc(500, center, 389, -2.6, -1.88)
    c.stroke()
    stamp(c, label.date + '   ' + label.time, 500, 198, 521, 34, pale, mono, 'center')
    stamp(c, label.kind, 500, 257, 521, 41, '#ffdc93', mono, 'center')
    stamp(c, label.project, 500, h - 222, 524, 38, pale, sans, 'center')
    stamp(c, [label.author, number].filter(Boolean).join('  ·  '), 500, h - 167, 415, 30, '#ffdc93', mono, 'center')
    return {
        left: 160,
        right: 840,
        top: 302,
        bottom: h - 278,
        ink: '#fff9de',
        body: '#c5ffed',
        family: sans,
        center: true
    }
}

function offering(c: Pen, label: Inscription, seed: number, h: number, number: string): PrintArea {
    const ink = '#29101a',
        red = '#bc2428'
    const random = randomSource(seed)
    c.beginPath()
    c.moveTo(87, 0)
    for (let y = 0; y < h; y += 14) c.lineTo(82 + random() * 15, y)
    c.lineTo(906, h - 9)
    for (let y = h - 9; y > 0; y -= 12) c.lineTo(898 + random() * 17, y)
    c.closePath()
    c.clip()
    stroke(c, 0, 0, 1000, h, '#ede0bd')
    for (let j = 0; j < 12; j++) {
        stroke(c, 99, j * 97, 805, 2, '#ab8d662a')
        stroke(c, 98, j * 97 + 2, 810, 3, '#ffffff60')
    }
    for (const x of [126, 137, 852, 863]) stroke(c, x, 10, 3, h - 19, red)
    for (const y of [26, h - 54]) stroke(c, 80, y, 835, 21, red)
    ellipse(c, 497, 141, 66, red)
    for (let i = 0; i < 27; i++) {
        const a = random() * 2 * Math.PI
        ellipse(c, 494 + 74 * Math.sin(a), 145 + 69 * Math.cos(a), random() * 6, red)
    }
    stamp(c, number || '一', 497, 156, 108, 43, '#ffefda', mono, 'center')
    stamp(c, label.project, 493, 287, 659, 52, ink, serif, 'center')
    stamp(c, label.kind, 497, 349, 645, 35, red, mono, 'center')
    stamp(c, label.date + '    ' + label.time, 492, h - 182, 621, 35, ink, mono, 'center')
    stamp(c, label.author, 492, h - 108, 619, 44, red, serif, 'center')
    return { left: 176, right: 814, top: 394, bottom: h - 238, ink, body: '#562c24', family: serif }
}

function tube(c: Pen, label: Inscription, _seed: number, h: number, number: string): PrintArea {
    const aqua = '#7cfac6'
    c.beginPath()
    c.roundRect(0, 0, 1000, h, 87)
    c.clip()
    const light = c.createRadialGradient(459, 327, 148, 505, 331, 562)
    light.addColorStop(0, '#113232')
    light.addColorStop(1, '#050917')
    c.fillStyle = light
    c.fillRect(0, 0, 1000, h)
    c.shadowBlur = 12
    c.shadowColor = '#4ef7bd8e'
    stamp(c, label.kind, 76, 85, 525, 44, aqua)
    stamp(c, [label.time, number].filter(Boolean).join('  '), 921, 85, 314, 38, '#ffc875', mono, 'right')
    stroke(c, 76, 119, 845, 3, aqua)
    stroke(c, 76, h - 135, 845, 3, aqua)
    stamp(c, label.project, 77, h - 65, 401, 37, aqua)
    stamp(c, [label.author, label.date].filter(Boolean).join('   '), 915, h - 68, 417, 29, aqua, mono, 'right')
    return { left: 78, right: 915, top: 152, bottom: h - 154, ink: '#fffed6', body: aqua, family: mono }
}

function reel(c: Pen, label: Inscription, seed: number, h: number, number: string): PrintArea {
    stroke(c, 0, 0, 1000, h, '#180f19')
    for (const x of [19, 944]) {
        c.globalCompositeOperation = 'destination-out'
        for (let j = 0; j < h; j += 55) stroke(c, x, j + 8, 36, 31, '#fff')
        c.globalCompositeOperation = 'source-over'
    }
    stroke(c, 74, 16, 852, h - 32, '#e0ae72')
    stroke(c, 78, 22, 844, h - 44, '#372433')
    const glow = c.createRadialGradient(548, h / 2, 15, 500, h / 2, 488)
    glow.addColorStop(0, '#8d5545')
    glow.addColorStop(1, '#210e21')
    c.fillStyle = glow
    c.fillRect(78, 22, 844, h - 44)
    const random = randomSource(seed)
    for (let i = 0; i < 24; i++) stroke(c, 86 + random() * 829, 22, 1, h - 44, '#fff2ab23')
    c.shadowBlur = 9
    c.shadowColor = '#190b0d'
    stamp(c, label.project, 500, 104, 632, 42, '#ffdc9b', serif, 'center')
    stamp(c, label.kind, 500, 164, 601, 29, '#ffeebc', mono, 'center')
    for (let j = -1; j <= 1; j++) ellipse(c, 500 + j * 26, 197, 4, '#ffeec4')
    stamp(
        c,
        [label.date, label.time, label.author, number].filter(Boolean).join(' · '),
        500,
        h - 76,
        731,
        29,
        '#ffe4b8',
        mono,
        'center'
    )
    return {
        left: 129,
        right: 871,
        top: 229,
        bottom: h - 132,
        ink: '#fff6d7',
        body: '#ffe8b9',
        family: serif,
        center: true
    }
}

function letter(c: Pen, label: Inscription, seed: number, h: number, number: string): PrintArea {
    const blue = '#23375e'
    stroke(c, 0, 0, 1000, h, '#f7e8cc')
    for (const y of [1, h - 37]) {
        for (let i = 0; i < 22; i++) {
            c.beginPath()
            c.moveTo(i * 51 - 15, y)
            c.lineTo(i * 51 + 16, y)
            c.lineTo(i * 51 + 39, y + 36)
            c.lineTo(i * 51 + 8, y + 36)
            c.fillStyle = i % 2 ? '#c33a35' : '#31558c'
            c.fill()
        }
    }
    for (let i = 1; i < 18; i++) stroke(c, 56, 242 + i * 49, 884, 1.6, '#6c64913b')
    stroke(c, 75, 259, 1.6, 544, '#ba281c60')
    stroke(c, 765, 76, 159, 197, '#293f6b')
    ellipse(c, 841, 153, 46, '#ffce9b')
    stroke(c, 788, 169, 89, 67, '#ad4541')
    stroke(c, 820, 198, 24, 41, blue)
    for (let i = 0; i < 4; i++) stroke(c, 876, 217 - 37 * i, 8, 28, '#eed2ba')
    for (let i = 0; i < 10; i++) for (const x of [765, 922]) ellipse(c, x, 79 + i * 21, 5, '#f7e8cc')
    c.save()
    c.translate(725, 206)
    c.rotate(-0.22)
    c.strokeStyle = '#642839aa'
    c.lineWidth = 5
    c.beginPath()
    c.arc(0, 0, 88, 0, Math.PI * 2)
    c.stroke()
    stamp(c, label.time || String(seed % 997), 0, 16, 141, 39, '#642839aa', mono, 'center')
    c.restore()
    stamp(c, label.date, 76, 127, 515, 36, blue)
    stamp(c, label.project, 73, 205, 515, 52, blue, serif)
    stamp(c, label.kind, 75, 261, 517, 33, '#9e302b')
    stamp(c, number, 83, h - 104, 126, 32, blue)
    stamp(c, label.author, 904, h - 99, 521, 47, blue, serif, 'right')
    return { left: 98, right: 902, top: 328, bottom: h - 182, ink: blue, body: '#313650', family: serif }
}

const art = [ticket, telephone, porthole, offering, tube, reel, letter]
const heights = [615, 782, 1000, 1180, 692, 680, 966]

interface Line {
    text: string
    family: string
    size: number
    height: number
    ink: string
}

// Keep unbroken identifiers, mixed scripts and emoji intact. Wrap long words
// at grapheme boundaries, and keep all continuation pages on the same object.
function paginate(c: Pen, area: PrintArea, page: Page, reverse: boolean, narrow: boolean) {
    const pages: Line[][] = [[]]
    const width = area.right - area.left
    let used = 0
    function paragraph(text: string, size: number, family: string, ink: string) {
        font(c, size, family)
        const height = Math.ceil(1.26 * size)
        function append(line: string) {
            if (used + height > area.bottom - area.top) {
                pages.push([])
                used = 0
            }
            pages[pages.length - 1].push({ text: line.trimEnd(), family, size, height, ink })
            used += height
        }
        let row = ''
        for (const word of text.split(/(\s+)/u)) {
            if (!word) continue
            if (c.measureText(row + word).width <= width) {
                row += word
                continue
            }
            if (row.trim()) append(row)
            row = word.trimStart()
            if (c.measureText(row).width <= width) continue
            const long = row
            row = ''
            for (const { segment } of graphemes.segment(long)) {
                if (row && c.measureText(row + segment).width > width) {
                    append(row)
                    row = ''
                }
                row += segment
            }
        }
        if (row || !text) append(row)
    }
    const titleSize = narrow ? 58 : area.family === mono ? 47 : area.family === serif ? 57 : 51
    const bodySize = narrow ? 46 : reverse ? 31 : area.family === serif ? 39 : 34
    paragraph(page.title, titleSize, area.family, area.ink)
    used += 16
    for (const line of page.text.split(/\r?\n/)) {
        if (!line.trim()) {
            used += bodySize * 0.32
            continue
        }
        paragraph(line, bodySize, reverse ? mono : area.family, area.body)
    }
    return pages
}

export function printObject(day: number, label: Inscription, content: Page, reverse: boolean, narrow: boolean) {
    const height = heights[day]
    const { context: c, map } = makeScreen(1000, height)
    const press = art[day]
    const seed = hash(label.id)
    c.save()
    const area = press(c, label, seed, height, '')
    c.restore()
    const pages = paginate(c, area, content, reverse, narrow)
    function print(n: number) {
        c.clearRect(0, 0, 1000, height)
        c.save()
        press(c, label, seed, height, pages.length > 1 ? `${n + 1} / ${pages.length}` : '')
        const lines = pages[n]
        const used = lines.reduce((total, line) => total + line.height, 0) + 16
        let y = area.top + Math.max(0, (area.bottom - area.top - used) * (area.center ? 0.5 : 0.13))
        let lastSize = lines[0]?.size
        for (const line of lines) {
            if (line.size !== lastSize) y += 16
            lastSize = line.size
            const left = area.center ? (area.left + area.right) / 2 : area.left
            stamp(
                c,
                line.text,
                left,
                y + line.size,
                area.right - area.left,
                line.size,
                line.ink,
                line.family,
                area.center ? 'center' : 'left'
            )
            y += line.height
        }
        c.shadowBlur = 0
        if (day === 4) {
            for (let i = 0; i < height; i += 5) stroke(c, 0, i, 1000, 2, '#00031147')
        } else if (day !== 1) {
            const rand = randomSource(seed)
            const specks = day === 5 ? 11000 : 8200
            for (let j = 0; j < specks; j++) {
                stroke(
                    c,
                    rand() * 1000,
                    rand() * height,
                    1 + rand() * 3,
                    1 + rand() * 2,
                    j % 2 ? '#260a1721' : '#fff5a516'
                )
            }
        }
        c.restore()
        map.needsUpdate = true
    }
    return { print, map, height, pages: pages.length }
}

// A single reusable texture feeds the auditorium or a bank of televisions.
// The message stays in the room even after the player puts the object down.
export function broadcast(set: Landscape, screens: ReturnType<typeof eye>[]) {
    const { map, context: c } = makeScreen(960, 540)
    set.own(map)
    const film = set.day === 5
    const paper = film ? '#ffdda1' : '#ff603b'
    const face = film ? serif : mono
    const area: PrintArea = { left: 60, right: 900, top: 91, bottom: 372, ink: '#ffedcd', family: face, body: paper }
    return (label: Inscription) => {
        stroke(c, 0, 0, 960, 540, film ? '#2f1922' : '#110b17')
        const first = paginate(c, area, { title: label.message.title, text: '' }, false, false)[0]
        if (film) {
            c.strokeStyle = paper
            c.lineWidth = 4
            c.strokeRect(22, 28, 916, 484)
            c.lineWidth = 1
            c.strokeRect(32, 37, 896, 466)
            for (let i = -1; i <= 1; i++) ellipse(c, 480 + 28 * i, 390, 5, paper)
        } else {
            stroke(c, 60, 128, 840, 4, paper)
            stroke(c, 60, 389, 840, 3, paper)
        }
        stamp(c, label.project, 480, 98, 783, 51, paper, face, 'center')
        let y = 274 - first.reduce((size, line) => size + line.height, 0) / 2
        for (const line of first) {
            stamp(c, line.text, 480, y + line.size, 840, line.size, area.ink, face, 'center')
            y += line.height
        }
        stamp(c, [label.kind, label.time].filter(Boolean).join('   /   '), 480, 458, 779, 36, paper, mono, 'center')
        map.needsUpdate = true
        for (const screen of screens) {
            screen.material.uniforms.playing.value = true
            screen.material.uniforms.picture.value = map
        }
    }
}
