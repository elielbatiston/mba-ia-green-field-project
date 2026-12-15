import { createCn } from "cn/config"

// Teach the class merger about the design-system tokens declared in
// app/globals.css. Without this, custom utilities such as `text-label-lg` are
// read as text colors (dropping `text-primary-foreground`) and `rounded-4`
// does not override `rounded-none`.
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display",
            "h1",
            "h2",
            "h3",
            "body-lg",
            "body-md",
            "caption",
            "label-md",
            "label-lg",
            "label-xl",
            "label-2xl",
            "helper",
            "overlay",
          ],
        },
      ],
      rounded: [{ rounded: ["0-5", "1", "1-5", "2", "3", "4", "5", "6"] }],
      shadow: [
        {
          shadow: [
            "card",
            "drawer-left",
            "button-focus",
            "showcase-card",
            "focus-ring",
          ],
        },
      ],
    },
  },
})
