import type { Activity } from '../../shared/model'
import { nextMemory, type Journey } from './journey'
import { createWorld, type Encounter, type Target, type World } from './world'
import { createStage, loadModels } from './stage'
import { createReader, type Reading } from './reader'
import { createSound } from './sound'
import { hash } from './seed'
import { rooms, trainRoom } from './rooms'
import { createCarriage, returnTicket } from './carriage'
import { traveller } from './movement'
import { constellation } from './constellation'
import type { Inscription } from './records'

export interface WalkView {
    day: number
    aboard: boolean
    count: number
    found: number[]
    paused: boolean
    target?: Target
    slot?: number
    reading?: Reading
    star?: number
    audio: boolean
    started: boolean
    notice?: string
}

interface Visit {
    journey: Journey
    start: number
    seen: Set<string>
    found: Set<number>
    repository: (id: string) => string
    timezone: string
    restoreId?: string
    onView: (view: WalkView) => void
    onOpen: (activity: Activity) => void
    onError: () => void
}

const movement = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'PageUp',
    'PageDown',
    'ShiftLeft',
    'ShiftRight'
])
export type Walk = Awaited<ReturnType<typeof walk>>

export async function walk(canvas: HTMLCanvasElement, signal: AbortSignal, visit: Visit) {
    const models = await loadModels(signal)
    signal.throwIfAborted()
    const stage = createStage(canvas, models)
    const { camera } = stage
    const { journey, seen, found, repository } = visit
    const { days } = journey
    const player = traveller(camera)
    const sky = constellation(stage.scene, journey, seen)
    const reader = createReader(stage, repository, visit.timezone, visit.restoreId, notify)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const keys = new Set<string>()
    const memories = new Map<number, Inscription>()
    let sound: ReturnType<typeof createSound> | undefined
    let world: World
    let day = visit.start
    let aboard = false
    let arrivalDue = false
    let browsed: number | undefined
    let star: number | undefined
    let selected: Encounter | undefined
    let paused = false,
        started = false,
        mousePreferred = false,
        captured = false,
        freeLook = false
    let seconds = 0,
        fade = 0,
        frame = 0,
        lastFrame = 0
    let notice: string | undefined, noticeTimer: number | undefined

    const focus = () => canvas.focus({ preventScroll: true })
    function queue() {
        if (!frame && !paused && !document.hidden && !signal.aborted) frame = requestAnimationFrame(tick)
    }
    function selectedSlot() {
        if (selected?.target.kind !== 'object') return
        const range = days[day].objects[selected.target.index]
        if (!range) return 0
        if (browsed !== undefined && browsed >= range.first && browsed < range.first + range.count) return browsed
        return range.first
    }
    function notify() {
        if (signal.aborted) return
        const chosen = star === undefined ? undefined : sky.records[star]
        visit.onView({
            day: chosen?.day ?? day,
            aboard: aboard && !chosen,
            count: seen.size,
            found: [...found],
            target: selected?.target,
            slot: chosen?.slot ?? selectedSlot(),
            reading: reader.current,
            star,
            paused,
            audio: !!sound,
            started,
            notice
        })
        queue()
    }
    function say(message: string, ms = 2850) {
        window.clearTimeout(noticeTimer)
        notice = message
        notify()
        noticeTimer = window.setTimeout(() => {
            notice = undefined
            notify()
        }, ms)
    }
    function stop() {
        keys.clear()
        queue()
    }
    let retryMouse: number | undefined
    function release() {
        window.clearTimeout(retryMouse)
        freeLook = false
        captured = false
        if (document.pointerLockElement === canvas) document.exitPointerLock()
    }
    function capture() {
        if (signal.aborted || paused || document.pointerLockElement === canvas) return
        mousePreferred = true
        focus()
        window.clearTimeout(retryMouse)
        const attempt = async (retry: boolean) => {
            try {
                await canvas.requestPointerLock()
            } catch {
                if (signal.aborted || paused || captured || document.activeElement !== canvas || !document.hasFocus())
                    return
                started = true
                freeLook = true
                notify()
                // A quick Resume after native Escape may fall inside Chromium's
                // cooldown. Keep relative motion, then retry the same click once.
                if (retry)
                    retryMouse = window.setTimeout(() => {
                        if (freeLook && document.hasFocus() && document.activeElement === canvas) void attempt(false)
                    }, 1400)
                else say('Move the mouse to look. Arrow keys also turn.')
            }
        }
        void attempt(true)
    }
    function lockChanged() {
        const previous = captured
        window.clearTimeout(retryMouse)
        captured = document.pointerLockElement === canvas
        if (captured && (paused || document.hidden)) {
            release()
            return
        }
        if (captured) {
            started = true
            freeLook = false
        } else if (previous && !paused) {
            // Chromium can reserve Escape for the native mouse release.
            escape()
            if (!paused && !notice) say('Click to look around again.', 2300)
            return
        }
        notify()
    }
    function pause() {
        paused = true
        release()
        stop()
        notify()
    }
    function resume(lock = false) {
        paused = false
        focus()
        if (lock || mousePreferred) capture()
        notify()
    }
    function back() {
        if (reader.current) reader.close()
        if (star !== undefined) {
            star = undefined
            sky.close()
        }
        stop()
        if (arrivalDue) {
            arrivalDue = false
            say('The last train is here. Find the passenger with the lantern.', 5000)
        } else notify()
    }
    function escape() {
        if (paused) resume()
        else if (reader.current || star !== undefined) back()
        else pause()
    }
    function chooseStar(at: number) {
        const size = sky.records.length
        if (!size) {
            say('Read something to leave a star.')
            return
        }
        const next = (at + size) % size
        if (star === next) return
        if (star === undefined) {
            reader.close()
            sky.layout(camera.aspect)
            fade = reduced.matches ? 1 : 0.31
        }
        star = next
        stop()
        notify()
    }
    function toggleSky() {
        if (paused) resume()
        if (star === undefined) chooseStar(sky.records.length - 1)
        else back()
    }
    function leave() {
        if (paused) resume()
        reader.close()
        if (star !== undefined) {
            star = undefined
            sky.close()
        }
        stop()
        notice = undefined
    }
    function go(index: number, slot?: number) {
        leave()
        const next = (index + days.length) % days.length
        if (!world || next !== day || aboard) {
            aboard = false
            world?.dispose()
            day = next
            world = createWorld(stage, journey, day, repository)
            const last = memories.get(day)
            if (last) world.remember?.(last)
            sound?.travel(day)
        }
        const idx =
            slot === undefined
                ? -1
                : days[day].objects.findIndex(({ first, count }) => slot >= first && slot < first + count)
        const anchor = world.encounters[idx]
        browsed = slot
        player.arrive(day, world, anchor)
        selected = anchor ?? player.aim(world)
        fade = reduced.matches ? 1 : 0.16
        notify()
        focus()
    }
    function board() {
        if (found.size < days.length) return
        leave()
        aboard = true
        arrivalDue = false
        browsed = undefined
        world.dispose()
        world = createCarriage(stage, journey, seen)
        player.arrive(trainRoom, world)
        selected = player.aim(world)
        fade = reduced.matches ? 1 : 0.12
        sound?.travel(trainRoom)
        notify()
        focus()
    }
    function findNext() {
        if (paused) resume()
        const cursor = star === undefined ? { day, slot: browsed } : sky.records[star]
        const next = nextMemory(days, cursor.day, seen, cursor.slot)
        if (next) go(next.day, next.slot)
        else if (seen.size) chooseStar(sky.records.length - 1)
        else say('No activity this week. The rooms are still here.')
    }
    function read(slot: number) {
        const record = days[day].items[slot]
        browsed = record ? slot : undefined
        if (!found.has(day)) {
            found.add(day)
            if (found.size === days.length) arrivalDue = true
        }
        if (record && !seen.has(record.id)) {
            const origin = selected!.center.clone()
            origin.y += 0.62
            sky.add(day, slot, seconds, origin)
            seen.add(record.id)
        }
        sound?.remember(hash(record?.id ?? days[day].date))
        stop()
        const label = reader.open(days[day], slot)
        memories.set(day, label)
        world.remember?.(label)
    }
    function nextItem(delta: number) {
        if (!reader.current || selected?.target.kind !== 'object') return
        const range = days[day].objects[selected.target.index]
        if (!range || range.count === 1) return
        read(range.first + ((reader.current.slot - range.first + range.count + delta) % range.count))
    }
    function interact() {
        notice = undefined
        if (reader.current) {
            back()
            return
        }
        if (star !== undefined) {
            const record = sky.records[star]
            go(record.day, record.slot)
            return
        }
        const target = selected?.target
        if (!target) {
            say('Look at a nearby object to interact.', 1650)
            return
        }
        if (target.kind === 'door') go(target.day)
        else if (target.kind === 'return') go(target.day, target.slot < 0 ? undefined : target.slot)
        else if (target.kind === 'visitor') {
            sound?.remember(hash(days[day].date))
            if (aboard) {
                stop()
                reader.ticket(returnTicket(journey, seen, repository))
            } else if (found.size === days.length) board()
            else say(rooms[day].whisper, 6200)
        } else read(selectedSlot()!)
    }
    function openWorkspace() {
        if (aboard || !reader.current) return
        const activity = days[day].items[reader.current.slot]
        if (activity) {
            release()
            visit.onOpen(activity)
        }
    }
    async function toggleSound() {
        if (sound) {
            sound.dispose()
            sound = undefined
            say('Sound off', 1300)
            return
        }
        try {
            const audio = createSound(aboard ? trainRoom : day)
            sound = audio
            await audio.enable()
            if (!signal.aborted && sound === audio) say('Sound on', 1300)
        } catch {
            sound?.dispose()
            sound = undefined
            say('Sound unavailable. Try again.')
        }
    }
    function turnPage(direction: number) {
        const current = reader.current?.page
        reader.turn(direction)
        if (current !== reader.current?.page) sound?.paper()
    }
    function keydown(event: KeyboardEvent) {
        if (paused || event.altKey || event.ctrlKey || event.metaKey || event.code === 'Escape') return
        const key = event.code
        if (key === 'Tab' && event.shiftKey) return
        const action = ['KeyE', 'Space', 'Enter'].includes(key)
        if (event.repeat && !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(key)) return
        if (!started) {
            started = true
            notify()
        }
        if (mousePreferred && !captured && !freeLook && !reader.current && movement.has(key)) capture()
        if (key === 'Tab' || key === 'KeyP') pause()
        else if (key === 'KeyM') void toggleSound()
        else if (key === 'KeyC') toggleSky()
        else if (key === 'KeyN') findNext()
        else if (action) interact()
        else if (reader.current) {
            if (key === 'KeyF') {
                if (!aboard && days[day].items[reader.current.slot]) sound?.paper()
                reader.flip()
            } else if (key === 'KeyO') openWorkspace()
            else if (key === 'KeyA' || key === 'ArrowLeft') nextItem(-1)
            else if (key === 'KeyD' || key === 'ArrowRight') nextItem(1)
            else if (['KeyW', 'ArrowUp', 'PageUp'].includes(key)) turnPage(-1)
            else if (['KeyS', 'ArrowDown', 'PageDown'].includes(key)) turnPage(1)
            else return
        } else if (star !== undefined) {
            if (['ArrowLeft', 'KeyA', 'BracketLeft'].includes(key)) chooseStar(star - 1)
            else if (['ArrowRight', 'KeyD', 'BracketRight'].includes(key)) chooseStar(star + 1)
            else return
        } else if (key === 'BracketLeft') go(day - 1)
        else if (key === 'BracketRight') go(day + 1)
        else if (/^Digit[1-7]$/.test(key)) go(Number(key.at(-1)) - 1)
        else if (movement.has(key)) {
            keys.add(key)
            queue()
        } else return
        event.preventDefault()
    }
    let starTravel = 0
    function mouse(event: MouseEvent) {
        if (paused || reader.current) return
        if (star !== undefined) {
            if (captured || freeLook) {
                starTravel += event.movementX
                if (Math.abs(starTravel) > 68) {
                    chooseStar(star + Math.sign(starTravel))
                    starTravel = 0
                }
            } else {
                const chosen = sky.pick(
                    {
                        x: (event.offsetX * 2) / canvas.clientWidth - 1,
                        y: 1 - (event.offsetY * 2) / canvas.clientHeight
                    },
                    canvas.clientWidth,
                    canvas.clientHeight
                )
                if (chosen >= 0) chooseStar(chosen)
            }
        } else if (captured || freeLook) {
            player.look(-event.movementX * 0.00265, -event.movementY * 0.00265)
            const target = player.aim(world)
            if (target !== selected) {
                selected = target
                notify()
            } else queue()
        }
    }
    let wheelTime = 0
    function wheel(event: WheelEvent) {
        event.preventDefault()
        if (paused || event.timeStamp - wheelTime < 103) return
        const dir = Math.sign(event.deltaY)
        if (reader.current) turnPage(dir)
        if (star !== undefined) chooseStar(star + dir)
        wheelTime = event.timeStamp
    }
    function tick(now: number) {
        frame = 0
        if (paused || document.hidden || signal.aborted) return
        if (now - lastFrame < 1000 / 60 - 0.65) {
            queue()
            return
        }
        const dt = Math.min(0.05, (now - lastFrame) / 1000)
        lastFrame = now
        try {
            if (!reduced.matches) seconds += dt
            if (star === undefined && !reader.current) {
                const destination = player.move(aboard ? trainRoom : day, world, keys, dt, reduced.matches, () => {
                    sound?.step()
                    if (!aboard && day === 2 && !reduced.matches) stage.ripple(camera.position.x, camera.position.z)
                })
                if (destination !== undefined) go(destination)
                const aim = player.aim(world)
                if (aim !== selected) {
                    selected = aim
                    notify()
                }
            }
            if (star === undefined) world.animate(seconds, selected?.target, seen, found, !!reader.current)
            fade = reduced.matches ? 1 : Math.min(1, fade + dt * 3.35)
            sky.update(seconds, reduced.matches, star)
            const reading = reader.update(seconds, dt, reduced.matches)
            stage.render(seconds, fade, star === undefined ? undefined : sky.overhead, reading)
            if (!reduced.matches || keys.size) queue()
        } catch {
            visit.onError()
        }
    }

    const resize = new ResizeObserver(() => {
        stage.resize()
        if (star !== undefined) sky.layout(camera.aspect)
        queue()
    })
    function dispose() {
        window.clearTimeout(noticeTimer)
        cancelAnimationFrame(frame)
        release()
        resize.disconnect()
        reader.dispose()
        world?.dispose()
        sky.dispose()
        stage.dispose()
        sound?.dispose()
    }
    signal.addEventListener('abort', dispose, { once: true })
    canvas.addEventListener('keydown', keydown, { signal })
    canvas.addEventListener(
        'keyup',
        (event) => {
            keys.delete(event.code)
            queue()
        },
        { signal }
    )
    canvas.addEventListener('click', capture, { signal })
    canvas.addEventListener('mousemove', mouse, { signal })
    canvas.addEventListener('wheel', wheel, { signal, passive: false })
    canvas.addEventListener('blur', stop, { signal })
    window.addEventListener(
        'blur',
        () => {
            stop()
            if (captured || freeLook) pause()
        },
        { signal }
    )
    document.addEventListener(
        'visibilitychange',
        () => {
            stop()
            sound?.pause(document.hidden)
        },
        { signal }
    )
    document.addEventListener('pointerlockchange', lockChanged, { signal })
    reduced.addEventListener('change', stop, { signal })
    canvas.addEventListener('webglcontextlost', visit.onError, { signal, once: true })
    resize.observe(canvas)
    stage.resize()
    go(day)
    return { go, board, findNext, toggleSky, pause, resume, escape, openWorkspace, toggleSound }
}
