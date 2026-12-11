import type { TourStep } from "@/components/tour/GuidedTour";

export interface StudioGuide {
  id: string;
  label: string;
  summary: string;
  steps: TourStep[];
}

export const STUDIO_TOUR: StudioGuide = {
  id: "tour",
  label: "Full tour",
  summary: "Everything in the Studio, in one pass.",
  steps: [
    {
      target: "studio-preview",
      title: "Watch and listen live",
      body: "Press Preview at any time to see the Arabic and translation move in time with the recitation.",
    },
    {
      target: "studio-timeline",
      title: "Your ayah timeline",
      body: "Each block is one ayah. Click a block to select it, or drag its gold edges to trim or extend it.",
    },
    {
      target: "studio-segment-bar",
      title: "Adjust the selected ayah",
      body: "Change when it starts and ends, move it, repeat it, or remove it.",
    },
    {
      target: "studio-add-controls",
      title: "Add ayahs or join clips",
      body: "Add an ayah the timeline is missing, or join another recitation onto your video.",
    },
    {
      target: "studio-tab-look",
      title: "Style your video",
      body: "Choose the shape, text size, line spacing, translation, and photo or video backgrounds.",
    },
    {
      target: "studio-fades",
      title: "Soft start and end fades",
      body: "Pick Gentle, Smooth, or Slow fades and choose whether they happen before the voice, balanced, or over the voice.",
    },
    {
      target: "studio-export",
      title: "Save your video",
      body: "Your work saves to your account as you go. Click Export video to download an MP4 ready to post. Click Guides for help with one feature at a time.",
    },
  ],
};

export const STUDIO_GUIDES: StudioGuide[] = [
  STUDIO_TOUR,
  {
    id: "timing",
    label: "Fix ayah timing",
    summary: "When the text changes too early or too late.",
    steps: [
      {
        target: "studio-timeline",
        title: "Select the ayah",
        body: "Click its block. It turns gold. Drag its left or right edge to change when it starts or ends. Extending it over the next ayah moves that ayah's edge too, so nothing plays twice.",
      },
      {
        target: "studio-start",
        title: "Or set the exact start",
        body: "Type a time, or use − and + to move it by 0.2 seconds. To match what you hear, pause the preview where the ayah begins and press Use playhead.",
      },
      {
        target: "studio-end",
        title: "Set the end the same way",
        body: "Times count from the start of the original recording.",
      },
      {
        target: "studio-undo",
        title: "Nothing is permanent",
        body: "Undo takes back one change at a time, including a whole drag.",
      },
    ],
  },
  {
    id: "cut",
    label: "Cut audio or bring it back",
    summary: "Leave out part of a recording, or restore it.",
    steps: [
      {
        target: "studio-timeline",
        title: "Cut part out",
        body: "Select an ayah and drag a gold edge inward. The part you cut turns gray: it's still in the recording, but not in your video. Cuts shorter than 2.5 seconds between ayahs still play, so natural pauses are kept.",
      },
      {
        target: "studio-timeline",
        title: "Bring it back",
        body: "Click a gray part and choose which ayah to add it to, or drag an ayah's edge over it.",
      },
      {
        target: "studio-segment-bar",
        title: "Remove a whole ayah",
        body: "Select it and press Remove. A green button with its number brings it back.",
      },
    ],
  },
  {
    id: "add",
    label: "Add or move ayahs",
    summary: "Fill in a missed ayah, repeat one, or change the order.",
    steps: [
      {
        target: "studio-preview",
        title: "Missing an ayah?",
        body: "If the recording recites an ayah the timeline missed, pause the preview right where that ayah begins.",
      },
      {
        target: "studio-add-controls",
        title: "Add it there",
        body: "Press Add ayah and choose it. It starts at the playhead. For an ayah this recording doesn't have, use Join clip to add it from a reciter.",
      },
      {
        target: "studio-move",
        title: "Change the order",
        body: "Move the selected ayah one place, or straight to the start or end. Repeat plays it again.",
      },
    ],
  },
  {
    id: "clips",
    label: "Join another recitation",
    summary: "Put two or more recordings in one video.",
    steps: [
      {
        target: "studio-tab-clips",
        title: "Open Clips",
        body: "Add a passage from a reciter, or upload a recording and its ayahs are found for you.",
      },
      {
        target: "studio-timeline",
        title: "It joins at the end",
        body: "Each recording gets its own color and a number: C1, C2 and so on.",
      },
      {
        target: "studio-move",
        title: "Reorder if you like",
        body: "Move ayahs to place the new clip where you want it.",
      },
    ],
  },
  {
    id: "look",
    label: "Text and background",
    summary: "Size, spacing, translation and background.",
    steps: [
      {
        target: "studio-text",
        title: "Arabic size and spacing",
        body: "More line spacing keeps vowel marks on long ayahs from touching the line above.",
      },
      {
        target: "studio-translation",
        title: "Translation",
        body: "Turn it on or off, and choose its language, size and font.",
      },
      {
        target: "studio-backgrounds",
        title: "Backgrounds",
        body: "Choose photos or videos under Look, or drag them here. They play in order and loop. Drag one to move it, or its edge to change how long it plays.",
      },
    ],
  },
];
