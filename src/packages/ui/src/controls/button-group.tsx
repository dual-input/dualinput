import type { HTMLAttributes } from "react"

import { cx } from "../lib/cx.ts"

// shadcn's button group in its Luma style, for buttons that act as one control, such as a split button: a button and a
// narrow one beside it that opens a menu (read in https://ui.shadcn.com/r/styles/base-luma/button-group.json on
// 2026-11-29). It takes the horizontal group alone. Coherent GT drops `:has()`, which shadcn's uses to find the last
// button and to style fields and selects inside a group, so the last button is `:last-child` here, and the rules for
// fields wait for a group that holds one (record/areas/architecture/coherent-gt.md, "CSS").

/**
 * Buttons side by side with their inner corners square, so they read as one control. Two buttons that meet lose the
 * second's left border, so an outline group draws one line between them, and a separator between buttons keeps it.
 * Both sit under the kit's root class, so each rule's selector carries a pseudo-class or an element's name to outrank the
 * class it overrides, such as the `rounded-4xl` a button's size gives it, whatever order Tailwind writes them in.
 */
export function ButtonGroup({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div role="group" className={cx("flex w-fit items-stretch [&>*:not(:first-child)]:rounded-l-none [&>*:not(:last-child)]:rounded-r-none [&>button+button]:border-l-0", className)} {...rest} />
}

/**
 * A line between a group's buttons, for buttons with no border of their own to split them, as a ghost's or a secondary's.
 * It runs the group's height, and a caller's vertical margin shortens it, as `my-1` does between a toolbar's ghosts. It's
 * a border, as the kit's Separator is, since a root scaled below 1 rounds a 1px width down to nothing.
 */
export function ButtonGroupSeparator({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div role="separator" aria-orientation="vertical" className={cx("relative shrink-0 self-stretch border-l border-input", className)} {...rest} />
}
