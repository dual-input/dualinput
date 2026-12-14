// A drawing of the submission bot's posts on Discord, for the docs' pictures: the Aircraft forum's list of posts beside
// the C172's post, whose first message is the profile's card and whose next is the card of an update waiting for
// approval. The words are the ones the bot writes, in src/bot/src/profiles/summary.ts and card.ts, with made-up people,
// so change a line here when the bot's changes. It's drawn rather than taken from Discord so the docs can tune what it
// shows and a picture of it holds nothing of a real server's, in each of Discord's two themes, which the address picks
// with `palette=light`, as tools/screenshots.ts asks for a light copy (user, 2026-12-14).
//
// The sizes, weights, and colors are Discord's, read in its web app on 2026-12-14: each color is the default its theme
// mixes an account's custom theme into, and the dark theme's backgrounds are as a screenshot of its desktop app showed
// them. Discord draws in its own typeface, gg sans, which isn't ours to use, so the drawing takes Noto Sans, the first
// font Discord falls back to.
//
//   node tools/dev.ts discord

import NOTO_400 from "@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2"
import NOTO_500 from "@fontsource/noto-sans/files/noto-sans-latin-500-normal.woff2"
import NOTO_600 from "@fontsource/noto-sans/files/noto-sans-latin-600-normal.woff2"
import NOTO_700 from "@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2"
import { ArrowUpDown, ChevronDown, Ellipsis, ExternalLink, Hourglass, MessageCircle, MessagesSquare, Search, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { CSSProperties, ReactNode } from "react"
import { createRoot } from "react-dom/client"

import { GLYPH, ICON, placeGlyph } from "@dualinput/ui"

import EXPERIMENTAL from "../../public/chips/experimental-badge-79e9fb33.png"
import PARTIAL from "../../public/chips/partial-badge-0ce41b08.png"

type Palette = "dark" | "light"

/** Discord's colors, by the names of the variables it keeps them in, such as `--text-muted`. */
const THEMES = {
  dark: {
    app: "#121214",
    pane: "#121214",
    strong: "#fbfbfb",
    text: "#efeff1",
    muted: "#96979e",
    subtle: "#abacb2",
    modSubtle: "rgba(151, 151, 159, 0.12)",
    borderSubtle: "rgba(151, 151, 159, 0.12)",
    borderNormal: "rgba(151, 151, 159, 0.2)",
    input: "rgba(0, 0, 0, 0.12)",
    mention: "rgba(88, 101, 242, 0.24)",
    mentionText: "#a9bbff",
    buttonText: "#fbfbfb",
  },
  light: {
    app: "#f3f3f4",
    pane: "#fbfbfb",
    strong: "#28282d",
    text: "#2e2e34",
    muted: "#6c6d76",
    subtle: "#595a63",
    modSubtle: "rgba(151, 151, 159, 0.12)",
    borderSubtle: "rgba(151, 151, 159, 0.28)",
    borderNormal: "rgba(151, 151, 159, 0.4)",
    input: "rgba(0, 0, 0, 0.02)",
    mention: "rgba(88, 101, 242, 0.24)",
    mentionText: "#2e3c88",
    buttonText: "#28282d",
  },
}
type Theme = (typeof THEMES)[Palette]

/** Discord's blurple, its primary buttons' and its APP tag's, and its green for success, an Approve button's. */
const BLURPLE = "#5865f2"
const GREEN = "#008043"
/** The gray the bot's own icons are drawn in, `GRAY` in src/bot/dev/icons.ts, so change both together. */
const ICON_GRAY = "#8b8b93"
/** Our app's icon's colors, the palette's background and primary, which the bot's avatar is. */
const AVATAR = { background: "#0a0a0a", glyph: "#74d4ff" }

const FONT = "'Noto Sans', sans-serif"
const FACES = [
  [400, NOTO_400],
  [500, NOTO_500],
  [600, NOTO_600],
  [700, NOTO_700],
]
  .map(([weight, url]) => `@font-face { font-family: "Noto Sans"; font-weight: ${weight}; src: url("${url}") format("woff2"); }`)
  .join("\n")

/** The scenes, by the IDs tools/screenshots.ts names their pictures by, with the name a person reads for each. */
const SCENES = { "profile-post": "A profile's post, with an update waiting" }

/** A text's look, as Discord's own classes set it: size, line height, and weight. */
const type = (size: number, line: number, weight: number, color: string): CSSProperties => ({ fontSize: size, lineHeight: `${line}px`, fontWeight: weight, color })

/** The bot's avatar, our app's icon in a circle, as Discord crops an avatar. */
function Avatar() {
  const { scale, offset } = placeGlyph(ICON.side, ICON.share)
  return (
    <svg viewBox={`0 0 ${ICON.side} ${ICON.side}`} width={40} height={40} aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx={ICON.side / 2} cy={ICON.side / 2} r={ICON.side / 2} fill={AVATAR.background} />
      <path d={GLYPH} transform={`translate(${offset} ${offset}) scale(${scale})`} fill="none" stroke={AVATAR.glyph} strokeWidth={ICON.stroke} strokeLinecap="round" />
    </svg>
  )
}

/** A mention, as Discord draws one: tinted, of a person or a role alike. */
function Mention({ t, children }: { t: Theme; children: ReactNode }) {
  return <span style={{ background: t.mention, color: t.mentionText, borderRadius: 3, padding: "0 2px", fontWeight: 500 }}>@{children}</span>
}

/** A button of a message's: a link's, with Discord's arrow after its label, or one of its own colors. */
function Button({ t, link, background, color, children }: { t: Theme; link?: boolean; background?: string; color?: string; children: ReactNode }) {
  const style: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    boxSizing: "border-box",
    height: 32,
    padding: "0 11px",
    marginRight: 8,
    borderRadius: 8,
    border: "1px solid rgba(153, 153, 153, 0.04)",
    background: background ?? t.modSubtle,
    ...type(14, 18, 500, color ?? t.buttonText),
  }
  return (
    <span role="button" style={style}>
      {children}
      {link && <ExternalLink size={16} style={{ marginLeft: 6 }} />}
    </span>
  )
}

/** The bot's More button, three dots one over the next, as `DOTS` in src/bot/dev/icons.ts draws them. */
function More({ t }: { t: Theme }) {
  return (
    <span role="button" aria-label="More" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", width: 36, height: 32, borderRadius: 8, border: "1px solid rgba(153, 153, 153, 0.04)", background: t.modSubtle }}>
      <svg viewBox="0 0 24 24" width={16} height={16} fill={ICON_GRAY} aria-hidden="true">
        <circle cx="12" cy="5" r="1.75" />
        <circle cx="12" cy="12" r="1.75" />
        <circle cx="12" cy="19" r="1.75" />
      </svg>
    </span>
  )
}

/** A reaction under a message, or in a post's tile: the emoji and how many reacted. */
function Reaction({ t, children }: { t: Theme; children: ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", width: 52, height: 28, borderRadius: 8, border: "1px solid transparent", background: t.modSubtle, ...type(14, 16, 500, t.text) }}>
      <span style={{ fontSize: 16, marginRight: 6 }}>🔔</span>
      {children}
    </span>
  )
}

/** A column's bar along its top: its icon and name, and its actions. */
function Bar({ t, children }: { t: Theme; children: ReactNode }) {
  return <div style={{ display: "flex", alignItems: "center", height: 48, padding: "0 16px", ...type(16, 20, 500, t.strong) }}>{children}</div>
}

/** A post's tile in the forum's list: its title, its first message's author, its reactions, replies, and age, and its picture. */
function Tile({ t, title, picture, replies, age, open }: { t: Theme; title: string; picture: string; replies: number; age: string; open?: boolean }) {
  return (
    <div style={{ display: "flex", marginTop: 16, padding: "12px 10px", borderRadius: 12, border: `1px solid ${open ? t.borderNormal : t.borderSubtle}`, background: open ? t.modSubtle : undefined }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, ...type(20, 24, 600, open ? t.strong : t.muted) }}>{title}</p>
        <p style={{ margin: "5px 0 0", ...type(14, 18, 600, t.muted) }}>Dual Input</p>
        <div style={{ display: "flex", alignItems: "center", marginTop: 9, ...type(14, 18, 400, t.text) }}>
          <Reaction t={t}>1</Reaction>
          <MessageCircle size={16} color={t.muted} fill={t.muted} style={{ marginLeft: 12 }} />
          <span style={{ marginLeft: 6, fontWeight: 500 }}>{replies}</span>
          <span style={{ marginLeft: 16 }}>{age}</span>
        </div>
      </div>
      <img src={picture} alt="" width={72} height={72} style={{ borderRadius: 8, marginLeft: 12 }} />
    </div>
  )
}

/** A filter's chip above the list, in Discord's pill. */
function Chip({ t, radius, children }: { t: Theme; radius: number; children: ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", boxSizing: "border-box", height: 32, padding: "0 10px", marginRight: 8, borderRadius: radius, border: `1px solid ${t.borderSubtle}`, background: t.modSubtle, ...type(14, 18, 500, t.subtle) }}>
      {children}
    </span>
  )
}

/** The Aircraft forum: its search, its filters, and its posts, the C172's open. */
function Forum({ t }: { t: Theme }) {
  return (
    <div role="region" aria-label="Forum" style={{ width: 544, flexShrink: 0, background: t.pane, borderTop: `1px solid ${t.borderSubtle}`, borderRight: `1px solid ${t.borderSubtle}`, borderTopRightRadius: 12 }}>
      <Bar t={t}>
        <MessagesSquare size={20} color={t.muted} style={{ marginRight: 8 }} />
        aircraft
      </Bar>
      <div style={{ padding: "6px 16px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", boxSizing: "border-box", height: 50, padding: "0 8px 0 14px", borderRadius: 12, border: `1px solid ${t.borderSubtle}`, borderBottomColor: t.borderNormal, background: t.input }}>
          <Search size={20} color={t.muted} />
          <span style={{ flex: 1, marginLeft: 10, ...type(18, 24, 500, t.muted) }}>Search or create a post...</span>
          <span style={{ display: "inline-flex", alignItems: "center", height: 32, padding: "0 12px", borderRadius: 8, background: BLURPLE, ...type(14, 18, 500, "#ffffff") }}>
            <MessageCircle size={16} fill="#ffffff" style={{ marginRight: 6 }} />
            New Post
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 16 }}>
          <Chip t={t} radius={24}>
            <ArrowUpDown size={16} style={{ marginRight: 6 }} />
            Sort &amp; View
            <ChevronDown size={16} style={{ marginLeft: 4 }} />
          </Chip>
          <span style={{ width: 1, height: 24, margin: "0 8px 0 0", background: t.borderNormal }} />
          <Chip t={t} radius={16}>
            <span style={{ color: t.strong, fontWeight: 400 }}>Closed</span>
          </Chip>
          <Chip t={t} radius={20}>
            All
            <ChevronDown size={16} style={{ marginLeft: 4 }} />
          </Chip>
        </div>
        <Tile t={t} title="Cessna 172 Skyhawk · Asobo" picture={PARTIAL} replies={1} age="2m ago" open />
        <Tile t={t} title="Baron 58P Professional · Black Square" picture={EXPERIMENTAL} replies={0} age="6d ago" />
      </div>
    </div>
  )
}

/** A message of the bot's: its avatar, its name with Discord's APP tag, the time, and what it says. */
function Message({ t, time, children }: { t: Theme; time: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", padding: "2px 16px", marginTop: 8 }}>
      <Avatar />
      <div style={{ marginLeft: 16, minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <span style={type(16, 22, 500, t.strong)}>Dual Input</span>
          <span style={{ marginLeft: 5, padding: "0 4.4px", borderRadius: 4, background: BLURPLE, ...type(12.8, 15, 600, "#ffffff") }}>APP</span>
          <span style={{ marginLeft: 8, ...type(12, 22, 500, t.muted) }}>{time}</span>
        </div>
        {children}
      </div>
    </div>
  )
}

/** A card, Discord's container for a message's parts, as wide as the message allows, which the bot's cards are. */
function Card({ t, label, children }: { t: Theme; label: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} style={{ marginTop: 4, maxWidth: 600, boxSizing: "border-box", padding: 16, borderRadius: 8, border: `1px solid ${t.borderSubtle}`, background: t.modSubtle }}>
      {children}
    </div>
  )
}

/** The line between days, with the date in its middle. */
function Day({ t, children }: { t: Theme; children: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", margin: "16px 16px 4px" }}>
      <span style={{ flex: 1, height: 1, background: t.borderNormal }} />
      <span style={{ padding: "2px 4px", ...type(12, 13, 600, t.muted) }}>{children}</span>
      <span style={{ flex: 1, height: 1, background: t.borderNormal }} />
    </div>
  )
}

/** The C172's post: its bar, its start, the profile's card, and an update's card waiting for approval. */
function Post({ t }: { t: Theme }) {
  const body = type(14, 19.25, 400, t.text)
  return (
    <div role="region" aria-label="Post" style={{ flex: 1, minWidth: 0, background: t.pane, borderTop: `1px solid ${t.borderSubtle}`, borderLeft: `1px solid ${t.borderSubtle}`, borderTopLeftRadius: 12 }}>
      <Bar t={t}>
        <span style={{ flex: 1 }}>Cessna 172 Skyhawk · Asobo</span>
        <Ellipsis size={20} color={t.muted} style={{ marginRight: 16 }} />
        <X size={20} color={t.muted} />
      </Bar>
      <div style={{ padding: "16px 16px 0" }}>
        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 64, height: 64, borderRadius: 32, background: t.modSubtle }}>
          <MessageCircle size={30} color={t.text} fill={t.text} />
        </span>
        <p style={{ margin: "8px 0 0", ...type(32, 40, 500, t.strong) }}>Cessna 172 Skyhawk · Asobo</p>
      </div>
      <Day t={t}>December 7, 2026</Day>
      <Message t={t} time="12/7/26, 10:44 PM">
        <Card t={t} label="Profile card">
          <div style={{ display: "flex" }}>
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, ...type(20, 27.5, 600, t.strong) }}>Cessna 172 Skyhawk</p>
              <p style={{ margin: "16px 0 0", ...type(16, 22, 600, t.strong) }}>Asobo</p>
              <p style={{ margin: "8px 0 0", ...body }}>
                Contributors: <Mention t={t}>xip</Mention>
              </p>
            </div>
            <img src={PARTIAL} alt="Partial" width={86} height={86} style={{ borderRadius: 8 }} />
          </div>
          <div style={{ marginTop: 24 }}>
            <Button t={t} link>
              View source
            </Button>
          </div>
        </Card>
        <p style={{ margin: "6px 0 0", ...type(14, 19.25, 400, t.subtle) }}>React with 🔔 to get pinged when a change goes live.</p>
        <div style={{ marginTop: 6 }}>
          <Reaction t={t}>1</Reaction>
        </div>
      </Message>
      <Day t={t}>December 14, 2026</Day>
      <Message t={t} time="12/14/26, 10:31 AM">
        <Card t={t} label="Submission card">
          <p style={{ margin: 0, ...type(16, 22, 600, t.strong) }}>
            New submission by <Mention t={t}>Sam</Mention>
          </p>
          <p style={{ margin: "2px 0 0", ...body }}>Fixed flaps not syncing</p>
          <p style={{ margin: "16px 0 0", display: "flex", alignItems: "center", ...type(14, 19.25, 700, t.strong) }}>
            <Hourglass size={18} color={ICON_GRAY} style={{ marginRight: 6 }} />
            Waiting for approval
          </p>
          <p style={{ margin: "2px 0 0", ...type(14, 19.25, 400, t.subtle) }}>
            Checks passed. <Mention t={t}>Reviewer</Mention> or <Mention t={t}>xip</Mention> can approve it.
          </p>
          <div style={{ display: "flex", marginTop: 16 }}>
            <Button t={t} background={GREEN} color="#ffffff">
              Approve
            </Button>
            <Button t={t} link>
              Changes
            </Button>
            <Button t={t} link>
              Open in VS Code
            </Button>
            <More t={t} />
          </div>
        </Card>
      </Message>
      <div style={{ height: 20 }} />
    </div>
  )
}

const query = new URLSearchParams(window.location.search)

function Page() {
  const [palette, setPalette] = useState<Palette>(query.get("palette") === "light" ? "light" : "dark")
  const shot = useRef<HTMLDivElement>(null)
  // The handle tools/screenshots.ts drives: the scenes by ID, the name a person reads for each, a jump to one, and the
  // element its picture is of. The page has one scene, so a jump changes nothing.
  useEffect(() => {
    Object.assign(window, { DUALINPUT_DEV: { scenes: Object.keys(SCENES), names: SCENES, show: () => undefined, shot: shot.current } })
  })
  const t = THEMES[palette]
  return (
    <div style={{ display: "flex", alignItems: "flex-start", minHeight: "100vh", padding: 24, boxSizing: "border-box", background: "#2a2a2e" }}>
      <style>{FACES}</style>
      <div ref={shot} style={{ display: "flex", flexShrink: 0, width: 1200, gap: 8, paddingTop: 8, background: t.app, font: `16px ${FONT}` }}>
        <Forum t={t} />
        <Post t={t} />
      </div>
      <div style={{ marginLeft: 24, font: `12px ${FONT}` }}>
        {(["dark", "light"] as const).map((one) => (
          <button key={one} type="button" onClick={() => setPalette(one)} style={{ marginRight: 6, fontWeight: one === palette ? 600 : 400 }}>
            {one === "dark" ? "Dark" : "Light"}
          </button>
        ))}
      </div>
    </div>
  )
}

createRoot(document.getElementById("page") as HTMLElement).render(<Page />)
