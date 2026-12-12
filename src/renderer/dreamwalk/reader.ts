import * as THREE from 'three'
import type { Day } from './journey'
import { printObject } from './printing'
import { inscription, readChanges, type Inscription, type Page } from './records'
import type { Stage } from './stage'

export interface Reading {
    slot: number
    title: string
    transcript: string
    reverse: boolean
    page: number
    pages: number
    loading: boolean
}

interface Piece {
    day?: Day
    slot: number
    label: Inscription
    page: number
    reverse: boolean
    changes?: Page
}

const liftTime = 0.38

// Foreground geometry has its own lens: a real CRT bezel, lifted handset,
// and slightly curved paper in front of the room where the object was found.
export function createReader(
    stage: Stage,
    repository: (id: string) => string,
    timezone: string,
    restoreId: string | undefined,
    changed: () => void
) {
    const root = new THREE.Group()
    const geometry = new THREE.PlaneGeometry(1, 1, 32, 8)
    const ink = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.025 })
    const sheet = new THREE.Mesh(geometry, ink)
    const receiver = new THREE.Mesh(stage.prop('Receiver').geometry, stage.prop('Receiver').material)
    const phone = new THREE.Mesh(stage.prop('Handset').geometry, stage.prop('Handset').material)
    root.add(sheet, receiver)
    stage.hands.add(root, phone)
    let piece: Piece | undefined
    let paper: ReturnType<typeof printObject> | undefined
    let text: Reading | undefined
    let lift = 0,
        flick = 0,
        turn = 0
    let narrow = false

    function print(redesign = false) {
        if (!piece) return
        const { label, day, reverse, slot } = piece
        const style = day?.day ?? 0
        const content = reverse ? (piece.changes ?? { title: 'Looking for changes…', text: '' }) : label.message
        if (!paper || redesign) {
            paper?.map.dispose()
            narrow = stage.lens.aspect < 0.87
            paper = printObject(style, label, content, reverse, narrow)
            paper.map.colorSpace = THREE.SRGBColorSpace
            paper.map.magFilter = THREE.LinearFilter
            paper.map.generateMipmaps = true
            paper.map.minFilter = THREE.LinearMipmapLinearFilter
            ink.map = paper.map
            ink.needsUpdate = true
            const position = geometry.getAttribute('position')
            for (let i = 0; i < position.count; i++) {
                const x = position.getX(i)
                const curve = [0.085, 0, 0.071, 0.17, 0.037, 0, 0.051][style]
                position.setZ(i, curve * (0.25 - x * x))
            }
            position.needsUpdate = true
            sheet.scale.y = paper.height / 1000
            receiver.visible = style === 4
            receiver.scale.setScalar(1 / 1.028)
            receiver.position.set(0.115 / 1.028, -1.31 / 1.028, -0.445 / 1.028)
            phone.visible = style === 1
        }
        piece.page = Math.min(piece.page, paper.pages - 1)
        paper.print(piece.page)
        text = {
            slot,
            title: label.message.title,
            transcript: [label.kind, label.project, label.date, label.time, label.author, content.title, content.text]
                .filter(Boolean)
                .join('\n'),
            page: piece.page,
            pages: paper.pages,
            reverse,
            loading: reverse && !piece.changes
        }
        changed()
    }
    function clear() {
        text = undefined
        piece = undefined
        paper?.map.dispose()
        paper = undefined
        ink.map = null
    }
    return {
        get current() {
            return text
        },
        ticket(label: Inscription) {
            piece = { label, slot: 0, page: 0, reverse: false }
            lift = 0
            flick = turn = 0
            print(true)
        },
        open(day: Day, slot: number) {
            const moving = !!piece
            piece = { day, label: inscription(day, slot, repository, timezone), slot, page: 0, reverse: false }
            lift = moving ? 1 : 0
            flick = moving ? 0.18 : 0
            turn = 0
            print(true)
            return piece.label
        },
        flip() {
            if (!piece) return
            const item = piece.day?.items[piece.slot]
            if (!item) return
            piece.page = 0
            piece.reverse = !piece.reverse
            turn = 0.32
            print(true)
            const selected = piece
            if (!selected.reverse || selected.changes) return
            void readChanges(item, restoreId).then((changes) => {
                if (piece !== selected) return
                selected.changes = changes
                if (selected.reverse) print(true)
            })
        },
        turn(delta: number) {
            if (!piece || !paper || paper.pages <= 1) return
            const page = THREE.MathUtils.clamp(piece.page + delta, 0, paper.pages - 1)
            if (page === piece.page) return
            piece.page = page
            flick = 0.14
            print()
        },
        close: clear,
        update(t: number, dt: number, reduced: boolean) {
            if (!piece || !paper) return 0
            const aspect = stage.lens.aspect
            if (narrow !== aspect < 0.87) print(true)
            const day = piece.day?.day ?? 0
            lift = reduced ? 1 : Math.min(1, lift + dt / liftTime)
            turn = reduced ? 0 : Math.max(0, turn - dt)
            flick = reduced ? 0 : Math.max(0, flick - dt)
            const remaining = (1 - lift) ** 3
            const width = Math.min(
                aspect * (day === 4 ? 1.37 : 1.82),
                ((day === 4 ? 1.139 : day === 1 ? 1.371 : 1.524) * 1000) / paper.height,
                2.39
            )
            root.position.set(
                day === 1 && !narrow ? 0.109 : 0,
                0.029 - remaining * 1.49 + Math.sin(t * 1.4) * 0.004,
                -2.414 - remaining * 0.42
            )
            root.scale.setScalar(width)
            const roll = [0.066, 0, 0.015, -0.04, 0, 0.0, -0.063][day]
            root.rotation.set(
                -0.49 * remaining,
                0.112 * remaining - 0.63 * Math.sin((turn * Math.PI) / 0.32),
                roll + 0.42 * flick + Math.sin(t * 0.714) * 0.004
            )
            if (day === 4 || day === 1) root.rotation.z = 0
            phone.scale.setScalar(0.92)
            phone.position.set(-Math.min(aspect * 0.93, 1.221) - remaining * 0.47, -0.354 - remaining * 1.2, -2.22)
            phone.rotation.set(0.29, 0.14, -1.073 + Math.sin(t * 0.77) * 0.012)
            return 1 - remaining
        },
        dispose() {
            clear()
            stage.hands.remove(root, phone)
            geometry.dispose()
            ink.dispose()
        }
    }
}
