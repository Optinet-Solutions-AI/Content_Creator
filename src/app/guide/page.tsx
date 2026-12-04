import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import QaChecklist from "@/components/QaChecklist";

export const metadata: Metadata = {
  title: "Guide for testers | Content creator",
  description: "Every screen in order, what to click, and what you should see.",
};

// The guide for people testing the tool. It names buttons exactly as they appear
// on screen, so when a label changes in the app, change it here too.

interface Step {
  /** What the tester does. */
  action: ReactNode;
  /** What must happen. A miss here is a bug. */
  expect?: ReactNode[];
  /** A judgement call the tester makes and notes down. */
  check?: ReactNode[];
}

interface Test {
  id: string;
  title: string;
  cost: string;
  intro?: ReactNode;
  steps: Step[];
  /** Short extra cases to try once. */
  also?: ReactNode[];
}

const b = (text: string) => <strong className="font-semibold text-ink">{text}</strong>;

const TESTS: Test[] = [
  {
    id: "sign-in",
    title: "Sign in",
    cost: "Free",
    steps: [
      {
        action: <>Open the site in a new private (incognito) window.</>,
        expect: [<>The {b("Sign in")} screen opens by itself, with Email and Password boxes.</>],
      },
      {
        action: <>Type the email with a wrong password and click {b("Sign in")}.</>,
        expect: [<>A red message under the boxes, and you stay on the Sign in screen.</>],
      },
      {
        action: <>Type the correct password and click {b("Sign in")}.</>,
        expect: [<>{b("Dashboard")} opens, asking &ldquo;What are we making today?&rdquo;</>],
      },
      {
        action: <>Copy the address of the Dashboard. Open a second private window and paste it.</>,
        expect: [<>The Sign in screen, not the videos. Nobody can see videos without signing in.</>],
      },
    ],
  },
  {
    id: "new-video",
    title: "Read the website, then make a video",
    cost: "About $0.01 to read the site, about $0.28 for the storyboard and frames",
    steps: [
      {
        action: <>Click {b("Brands")} in the side menu and open the brand. Type its website and click {b("Read website")}.</>,
        expect: [
          <>
            Within about a minute, a green line says what was found, for example &ldquo;Found 8 things you sell, with 8 photos&rdquo;. The logo from the
            site&apos;s header and the brand colours fill in under {b("Colours and logo")}.
          </>,
          <>A {b("What you sell")} section shows each product or service with a photo from the website.</>,
        ],
        check: [
          <>Is every item really something the business sells, with a photo of that item? Remove a wrong one with the {b("×")} on its photo.</>,
          <>Is the logo the one in the website&apos;s header?</>,
        ],
      },
      {
        action: <>Click {b("Save brand")}, then {b("Start creating")}.</>,
        expect: [
          <>
            {b("Dashboard")}, for your business. Under {b("1. What is it about?")}, the items from Brand appear as photo tiles, the first
            one outlined in blue, plus a {b("Something else")} tile.
          </>,
          <>There are only two big buttons: {b("Make a video")} and {b("Make an image")}, each with its price underneath. Nothing else to fill in.</>,
        ],
      },
      {
        action: <>Pick one item. Pick no angle, leave the box under it empty, and click {b("Make a video")}.</>,
        expect: [
          <>A new screen says &ldquo;Planning the video&rdquo;. Within about a minute a storyboard of 4 to 7 shots appears, with a name the tool chose.</>,
          <>It then moves on to step {b("2 Frames")} by itself and starts making every frame. No clip is made, and nothing more is charged, until you approve.</>,
        ],
        check: [<>Is the storyboard about the item you picked, and does it fit the business?</>],
      },
    ],
    also: [
      <>
        {b("An angle.")} Under {b("2. The angle")}, click {b("Offer")} and type &ldquo;20% off this week&rdquo; in the box below it, then make the
        video. Expect a storyboard built around the offer. Try {b("Customer story")} and {b("Mood")} too: each should give a clearly different video.
      </>,
      <>
        {b("Something else.")} Click {b("Something else")}, type what it is and add a photo. Leaving the name, the angle and the box all empty gives
        a red message and creates nothing.
      </>,
      <>
        {b("Copying an ad.")} Open {b("More options")}, add an ad video under {b("Copy an ad video")}, then click {b("Make a video")}. Expect a shot list
        that follows the ad&apos;s cuts, with your item in place of theirs.
      </>,
    ],
  },
  {
    id: "shot-list",
    title: "Shot list (step 1)",
    cost: "Free, except starting over",
    intro: (
      <>
        {b("Make a video")} goes straight on to Frames, so click {b("1 Shot list")} in the step row to come back here. Nothing here costs money except{" "}
        {b("Start the shot list over")}, which is about $0.03. The checks marked &ldquo;original&rdquo; apply only when copying an ad video.
      </>
    ),
    steps: [
      {
        action: <>Look at the dark strip.</>,
        expect: [
          <>One tile per shot, labelled &ldquo;Shot 1&rdquo;, &ldquo;Shot 2&rdquo; and so on, each with its length in seconds.</>,
          <>Each tile shows a still picture taken from your test video at that shot.</>,
        ],
        check: [<>Do the shots match the real cuts in your video? Note any shot that is missing or split wrongly.</>],
      },
      {
        action: <>Read the paragraph above the strip.</>,
        expect: [<>Two or three sentences on what the original ad sells and why it works.</>],
      },
      {
        action: <>Look at the right panel, under {b("Check the shot list")}.</>,
        expect: [
          <>
            {b("Product")} and {b("What must stay true about it")} are already filled in from your photos.
          </>,
        ],
        check: [<>Is the description accurate? Colour, length, shape and material should match the photos.</>],
      },
      {
        action: (
          <>
            Change a word in {b("What must stay true about it")}, click outside the box, then refresh the page.
          </>
        ),
        expect: [<>Your change is still there.</>],
      },
      {
        action: (
          <>
            Under the first tile, read {b("In the original")} and {b("Your version shows")}.
          </>
        ),
        expect: [<>&ldquo;Your version shows&rdquo; describes the same shot with your product in it, and does not name the other brand.</>],
      },
      {
        action: (
          <>
            Edit {b("Your version shows")}, {b("How it moves")} and {b("Seconds")} for one shot, click outside each box, then refresh.
          </>
        ),
        expect: [<>All three changes are kept, and the seconds at the top of that tile match.</>],
      },
      {
        action: <>Click {b("Add a shot")} at the end of the strip.</>,
        expect: [<>A new empty shot appears at the end.</>],
      },
      {
        action: <>Click {b("Remove shot")} under the shot you just added.</>,
        expect: [<>It disappears and the other shots are unchanged.</>],
      },
      {
        action: <>In the right panel, open {b("Frames made by")}.</>,
        expect: [
          <>
            {b("GPT Image 2")} and {b("Placeholder cards")} can be chosen. The Nano Banana options say &ldquo;needs a key&rdquo; and cannot be chosen.
          </>,
          <>The blue button shows the number of frames and the total price, and the price changes when you switch model.</>,
        ],
      },
    ],
  },
  {
    id: "frames",
    title: "Frames (step 2)",
    cost: "Free, or about $0.04 a frame",
    intro: (
      <>
        {b("Make a video")} already makes the frames with the default model. To try another model, go back to {b("1 Shot list")}, pick it under{" "}
        {b("Frames made by")} and click the blue button. {b("Placeholder cards")} are free for checking the buttons.
      </>
    ),
    steps: [
      {
        action: <>Watch the Frames step after {b("Make a video")}, or click the blue {b("Make N frames")} button on the Shot list step.</>,
        expect: [
          <>
            The screen moves to step {b("2 Frames")}. Each tile says &ldquo;Making the frame&rdquo; and pulses, then shows its picture. GPT Image 2 takes
            about 30 seconds a frame, three at a time.
          </>,
          <>
            A small {b("Original")} thumbnail in the bottom-left corner of each tile, for comparing.
          </>,
        ],
      },
      {
        action: <>With GPT Image 2, compare each frame with your product photos.</>,
        check: [
          <>Is the product the right colour, length, shape and material in every frame? This is the most important check in the whole tool.</>,
          <>Does each frame copy the framing of the Original thumbnail, with a different person and no text from the other brand?</>,
        ],
      },
      {
        action: (
          <>
            Under one frame, type a correction in {b("What to change")}, for example &ldquo;Dress down to the ground&rdquo;, and click{" "}
            {b("Change the frame")}.
          </>
        ),
        expect: [<>Only that frame is redone. The change is applied and the rest of the picture stays the same.</>],
      },
      {
        action: (
          <>
            Under another frame, leave {b("What to change")} empty and click {b("Try a new frame")}.
          </>
        ),
        expect: [<>A completely new picture for that shot.</>],
      },
      {
        action: <>Click {b("Approve this frame")} under one frame.</>,
        expect: [
          <>
            A green outline and an {b("Approved")} label on the tile. The button now reads &ldquo;Approved. Undo&rdquo;.
          </>,
        ],
      },
      {
        action: <>Click {b("Approved. Undo")}.</>,
        expect: [<>The outline and label go away.</>],
      },
      {
        action: <>Look at the right panel before all frames are approved.</>,
        expect: [
          <>
            The blue {b("Make the draft")} button is greyed out, with the line &ldquo;Approve all N frames to unlock the draft.&rdquo;
          </>,
        ],
      },
      {
        action: <>Click {b("Approve all frames")} in the right panel.</>,
        expect: [
          <>
            Every tile turns green and {b("Make the draft")} becomes clickable.
          </>,
        ],
      },
      {
        action: <>Redo one approved frame.</>,
        expect: [
          <>
            That frame loses its approval, and {b("Make the draft")} is locked again until you approve it.
          </>,
        ],
      },
      {
        action: <>Check &ldquo;Spent on this video&rdquo; at the bottom of the right panel.</>,
        expect: [<>The Frames line counts every frame made, including redos, and the total matches the prices on the buttons you pressed.</>],
      },
    ],
  },
  {
    id: "draft",
    title: "Draft (step 3)",
    cost: "Free, or about $0.25 for a 3-second shot",
    intro: (
      <>
        Run this with {b("Moving stills")} (free) first. Run it with {b("Kling 3.0")} only when Chris asks for a paid test.
      </>
    ),
    steps: [
      {
        action: <>On the Frames step, open {b("Draft made by")} in the right panel.</>,
        expect: [
          <>
            {b("Kling 3.0")} and {b("Moving stills")} can be chosen. Seedance and Magi 2 say &ldquo;needs a key&rdquo;. Mac mini says &ldquo;not connected
            yet&rdquo;.
          </>,
          <>The price on the blue button changes with the model. Moving stills shows &ldquo;free&rdquo;.</>,
        ],
      },
      {
        action: <>Click {b("Make the draft")}.</>,
        expect: [
          <>
            The screen moves to step {b("3 Draft")}. Each tile says &ldquo;Making the clip&rdquo;, then becomes a small video player.
          </>,
          <>Moving stills finishes in a few seconds per shot. Kling takes a few minutes; the tiles update by themselves, with no need to refresh.</>,
        ],
      },
      {
        action: <>Play one clip in its tile.</>,
        expect: [
          <>With Moving stills, a slow zoom into the approved frame. With Kling, real movement that follows &ldquo;How it moves&rdquo; from the shot list.</>,
        ],
        check: [<>With Kling: does the product keep its shape, length and colour for the whole clip?</>],
      },
      {
        action: <>In the right panel, click {b("Play it through")}.</>,
        expect: [<>The clips play one after another in shot order, and the counter steps from &ldquo;Shot 1 of N&rdquo; to the last shot.</>],
      },
      {
        action: <>Click {b("Redo this clip")} under one shot.</>,
        expect: [<>Only that tile goes back to &ldquo;Making the clip&rdquo;. The other clips stay as they are.</>],
      },
      {
        action: (
          <>
            Go back to step {b("2 Frames")}, redo one frame, approve it, and return to step {b("3 Draft")}.
          </>
        ),
        expect: [
          <>That shot&apos;s clip is gone and its button reads &ldquo;Make this clip&rdquo;, because its frame changed. The other clips are untouched.</>,
        ],
      },
      {
        action: <>Check the right panel while any clip is missing or still being made.</>,
        expect: [
          <>
            {b("Make the final")} is greyed out, with the line &ldquo;Waiting for every draft clip to finish.&rdquo;
          </>,
        ],
      },
    ],
  },
  {
    id: "final",
    title: "Final (step 4)",
    cost: "Free, or about $0.34 for a 3-second shot at 1080p",
    steps: [
      {
        action: (
          <>
            On the Draft step, open {b("Final made by")} and {b("Final quality")} in the right panel.
          </>
        ),
        expect: [
          <>Kling 3.0 offers 720p and 1080p. Moving stills offers 720p and 1080p, both free.</>,
          <>
            The price on {b("Make the final")} changes when you change the model or the quality.
          </>,
        ],
      },
      {
        action: <>Click {b("Make the final")}.</>,
        expect: [
          <>
            The screen moves to step {b("4 Final")} and each tile shows &ldquo;Making the clip&rdquo;, then a video player.
          </>,
        ],
      },
      {
        action: <>Wait until every tile has a clip, then click {b("Play it through")} in the right panel.</>,
        expect: [<>The same shots as the draft, at higher quality. With Kling the movement differs slightly from the draft; that is expected.</>],
      },
      {
        action: <>Click {b("Join into one video")}.</>,
        expect: [
          <>
            The button reads &ldquo;Joining&rdquo; for up to a minute, then the panel title changes to {b("Finished video")} with one player.
          </>,
        ],
      },
      {
        action: <>Play the finished video.</>,
        expect: [
          <>All shots in order, each cut to the seconds set on the shot list, so the total length matches the figure under the video&apos;s name.</>,
          <>If you added a logo, it sits in the top-right corner for the whole video.</>,
          <>No sound. The finished video is silent for now.</>,
        ],
      },
      {
        action: <>Click {b("Download the video")}.</>,
        expect: [<>An MP4 file downloads and plays on your computer, upright (taller than wide).</>],
      },
      {
        action: <>Click {b("Assets")} in the side menu.</>,
        expect: [
          <>
            This video is marked {b("Finished")}, with its first frame as the cover and the amount spent.
          </>,
        ],
      },
    ],
  },
  {
    id: "image-post",
    title: "Make an image",
    cost: "About $0.08 for two versions",
    steps: [
      {
        action: <>On {b("Dashboard")}, pick an item and click {b("Make an image")}.</>,
        expect: [<>The image screen opens and two versions start straight away, &ldquo;Making the image&rdquo;, then appear side by side as 4:5 feed posts.</>],
        check: [<>Is the item true to its website photo in each version?</>],
      },
      {
        action: (
          <>
            Back on {b("Dashboard")}, click the {b("Offer")} angle, type &ldquo;20% off this week&rdquo; in the box, open {b("More options")}, set {b("Image shape")} to
            Story, 9:16, and click {b("Make an image")}.
          </>
        ),
        expect: [<>Two tall 9:16 versions.</>],
        check: [<>Is any text on the image spelled exactly as typed? Image models sometimes misspell words.</>],
      },
      {
        action: <>Under one version, type a change such as &ldquo;Make the text bigger&rdquo; and click {b("Change it")}.</>,
        expect: [<>Only that version is redone, with the change applied.</>],
      },
      {
        action: <>Click {b("Make another version")} in the right panel.</>,
        expect: [<>A new version is added and made from the same brief.</>],
      },
      {
        action: <>Click {b("Use this one")} under the version you like.</>,
        expect: [
          <>It gets a green outline and a {b("Picked")} label, and the right panel shows it with {b("Download the image")} and {b("Schedule a post")}.</>,
        ],
      },
      {
        action: <>Click {b("Assets")} in the side menu, then the {b("Finished")} tab.</>,
        expect: [<>The image post is listed with its picked image. Clicking it opens the image with Download and Schedule a post.</>],
      },
    ],
  },
  {
    id: "calendar",
    title: "Campaigns and the calendar",
    cost: "Less than $0.01 a caption",
    intro: (
      <>
        You need at least one finished video (Test 6). Posting to Instagram, Facebook, TikTok and LinkedIn is not connected yet, so nothing is
        published from here.
      </>
    ),
    steps: [
      {
        action: <>Click {b("Campaigns")} in the side menu. In {b("New campaign")} on the right, click {b("Create campaign")} with the name empty.</>,
        expect: [<>A red message asking for a name. Nothing is created.</>],
      },
      {
        action: <>Fill in a name and a goal, set an end date before the start date, and click {b("Create campaign")}.</>,
        expect: [<>A red message saying the end date is before the start date.</>],
      },
      {
        action: <>Fix the dates, pick platforms and a colour, and click {b("Create campaign")}.</>,
        expect: [<>The campaign appears on the left with its dates, &ldquo;0 posts&rdquo; and its platforms.</>],
      },
      {
        action: <>Click {b("Fill with posts")} on the campaign. Pick your finished videos, 3 posts a week, a time, and keep &ldquo;Write a caption for each video with AI&rdquo; ticked.</>,
        expect: [
          <>A line under the form says how many draft posts will be added and between which dates. The number changes when you change posts a week.</>,
        ],
      },
      {
        action: <>Click {b("Add N draft posts")}.</>,
        expect: [
          <>The button shows each caption being written, then the {b("Calendar")} opens on that month, showing only this campaign.</>,
          <>Posts sit on 3 days a week, each with the video&apos;s cover, the time and platform letters (IG, FB, TT, IN), with a dashed outline because they are drafts.</>,
        ],
      },
      {
        action: <>Click one post.</>,
        expect: [<>The {b("Edit post")} window opens with the video, campaign, platforms, date, time and the AI caption filled in.</>],
        check: [<>Does the caption suit the video and the campaign goal? Is it free of wrong product details?</>],
      },
      {
        action: <>Type a note such as &ldquo;mention free delivery&rdquo; and click {b("Rewrite with AI")}.</>,
        expect: [<>A new caption that follows the note.</>],
      },
      {
        action: <>Change the time, then click {b("Schedule")}.</>,
        expect: [<>The window closes and the post moves to the new time with a solid outline: it is scheduled.</>],
      },
      {
        action: <>Open a post, untick every platform, and click {b("Schedule")}.</>,
        expect: [<>A red message asking you to pick at least one platform.</>],
      },
      {
        action: <>Open a scheduled post and click {b("Mark as posted")}.</>,
        expect: [<>The post shows faded with a tick. The count at the top moves from scheduled to posted.</>],
      },
      {
        action: <>Hover over an empty day and click the {b("+")} that appears.</>,
        expect: [<>A {b("New post")} window for that day at 10:00.</>],
      },
      {
        action: <>Use {b("‹")}, {b("›")} and {b("Today")} beside the month name, and switch the filter between {b("All posts")} and the campaign.</>,
        expect: [<>The month changes, and the filter hides posts from other campaigns.</>],
      },
      {
        action: <>Open a finished video, go to step {b("4 Final")}, and click {b("Schedule a post")}.</>,
        expect: [<>The calendar opens with a new post for that video, tomorrow at 10:00.</>],
      },
      {
        action: <>On the Campaigns screen, delete the campaign.</>,
        expect: [<>The campaign is gone, but its posts stay on the calendar, now grey because they belong to no campaign.</>],
      },
    ],
  },
  {
    id: "week-brand-insights",
    title: "This week, Brand and Insights",
    cost: "Under $0.01 a quality check",
    steps: [
      {
        action: <>On the brand, look at {b("About")} after reading the website (Test 2).</>,
        expect: [<>Business name, what you sell, audience, tone, market and industry are filled in. Anything you had already typed is kept, not replaced.</>],
        check: [<>Is each field true to the business? Correct anything wrong and click {b("Save brand")}.</>],
      },
      {
        action: <>Upload a different logo under {b("Colours and logo")} and save.</>,
        expect: [<>The new logo shows in the box, and reading the website again does not replace it.</>],
      },
      {
        action: <>Click {b("This week")}. You need posts dated this week (Test 8).</>,
        expect: [
          <>Posts grouped by day. Each shows {b("Needs approval")}, {b("Approved")}, {b("Posted")} or {b("Skipped")}, the time, platforms, campaign and caption.</>,
          <>A post with no platform picked is left out of {b("Approve N posts")}, with a line saying so.</>,
        ],
      },
      {
        action: <>Click a post. Try {b("Video")} and {b("As a post")} at the top left, then each tab: {b("Why")}, {b("Caption")}, {b("Quality")}, {b("Activity")}.</>,
        expect: [
          <>{b("As a post")} shows the post as it would look on Instagram, with your brand name and logo.</>,
          <>{b("Quality")}: click {b("Check quality")}. A score out of 10 and up to three fixes appear, and the score shows on the post card.</>,
          <>{b("Activity")} lists what happened to this post, newest first.</>,
        ],
        check: [<>Are the quality fixes sensible for this caption and your brand?</>],
      },
      {
        action: <>Click {b("Approve")}, then on another post click {b("Skip")}.</>,
        expect: [<>The approved post shows {b("Approved")}; the skipped one shows {b("Skipped")} and is struck through on the calendar.</>],
      },
      {
        action: <>Click {b("Approve N posts")} at the top.</>,
        expect: [<>Every post that needs approval and has a platform becomes {b("Approved")}.</>],
      },
      {
        action: <>Click {b("Insights")}. Look at {b("Spend")}, {b("Posts")} and {b("Activity")}.</>,
        expect: [
          <>{b("Spend")}: totals, a bar for each day of the last 30 days (hover a bar for its amount), and spend by step and by model.</>,
          <>{b("Posts")}: counts by status, platform and campaign.</>,
          <>{b("Activity")}: everything recorded, newest first: videos started and finished, posts added, approved and skipped, brand updates.</>,
        ],
        check: [<>Do the Spend totals match the &ldquo;Spent on this video&rdquo; figures inside each video?</>],
      },
    ],
  },
  {
    id: "videos-and-models",
    title: "Videos list, deleting, and Models",
    cost: "Free",
    steps: [
      {
        action: <>Click {b("Assets")} in the side menu.</>,
        expect: [
          <>Every video you started, newest first. Each shows a cover, its name, the step it is on, the number of shots, its length and what it has cost.</>,
        ],
      },
      {
        action: <>Click a video that is part-way through.</>,
        expect: [<>It opens on the furthest step it has reached, with everything you made still there.</>],
      },
      {
        action: (
          <>
            Open a video you no longer need and click {b("Delete video")} on the right of the step row. Click Cancel on the question that appears.
          </>
        ),
        expect: [<>Nothing is deleted.</>],
      },
      {
        action: <>Click {b("Delete video")} again and confirm.</>,
        expect: [<>You return to Assets and the video is gone. It cannot be brought back.</>],
      },
      {
        action: <>Click {b("Models")} in the side menu.</>,
        expect: [
          <>
            Under Video: {b("Kling 3.0")} reads &ldquo;Connected&rdquo;; Seedance 2.0, Seedance 2.0 Mini and Magi 2 read &ldquo;No key yet&rdquo;; Mac mini
            reads &ldquo;Not set up yet&rdquo;; Moving stills reads &ldquo;Ready&rdquo;.
          </>,
          <>
            Under Frames: {b("GPT Image 2")} reads &ldquo;Connected&rdquo;; the two Nano Banana models read &ldquo;No key yet&rdquo;; Placeholder cards reads
            &ldquo;Ready&rdquo;.
          </>,
          <>Under Storage: &ldquo;Connected to Supabase&rdquo;.</>,
          <>
            At the top, {b("Kling balance")}: the amount left after the last Kling clip. Before any Kling clip it says Kling has not reported a balance yet.
          </>,
        ],
        check: [<>Do the prices on this page match the prices shown on the buttons inside a video?</>],
      },
    ],
  },
];

const LIMITS: ReactNode[] = [
  <>
    {b("Page links.")} A link to a Facebook, Instagram or TikTok page is refused. Save the video and upload the file.
  </>,
  <>
    {b("No sound.")} Finished videos are silent, and the &ldquo;Text on screen&rdquo; words are not drawn onto the video yet.
  </>,
  <>
    {b("Greyed-out models.")} Seedance, Magi 2, Nano Banana and Mac mini cannot be chosen until they are connected.
  </>,
  <>
    {b("Draft and final differ.")} The final is made again from the same frames, so its movement is close to the draft, not identical.
  </>,
  <>
    {b("Short shots cost a minimum.")} Kling makes at least 3 seconds per clip, so a 2-second shot is charged as 3 and trimmed when joined.
  </>,
  <>
    {b("Fast cuts.")} The shot list is read from two stills per second, so cuts shorter than half a second can be merged into one shot.
  </>,
  <>
    {b("Large files.")} A video over 50 MB fails to upload.
  </>,
  <>
    {b("No views or likes yet.")} Insights shows spend and post counts. Views, likes and reach need posting to be connected first.
  </>,
  <>
    {b("Automatic posting is coming soon.")} Social accounts cannot be connected yet, and the &ldquo;Post automatically&rdquo; option is greyed out with a
    Coming soon label. Until then, scheduled posts are published by hand and marked as posted.
  </>,
  <>
    {b("Accounts.")} There is no sign-up or forgotten-password screen. Chris creates accounts.
  </>,
  <>
    {b("Refreshing.")} A refresh always reopens a video on the furthest step it has reached, not the step you were looking at.
  </>,
];

const SECTIONS = [
  { id: "qa", title: "QA checklist" },
  { id: "new", title: "What's new: test these first" },
  { id: "before", title: "Before you start" },
  { id: "where", title: "Where everything is" },
  ...TESTS.map((t, i) => ({ id: t.id, title: `Test ${i + 1}: ${t.title}` })),
  { id: "limits", title: "Known limits, not bugs" },
  { id: "report", title: "Reporting a problem" },
];

const h2 = "scroll-mt-6 text-xl font-semibold tracking-tight";
const th = "px-3 py-2 text-left text-xs font-medium text-graphite";
const td = "border-t border-line px-3 py-2.5 align-top";

function Outcomes({ kind, items }: { kind: "Expect" | "Check"; items: ReactNode[] }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5 text-sm text-graphite">
          <span
            className={`mt-0.5 h-fit shrink-0 rounded-sm px-1.5 py-px text-xs font-semibold ${kind === "Expect" ? "bg-ok/10 text-ok" : "bg-film/25 text-ink"}`}
          >
            {kind}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function Guide() {
  return (
    <div className="mx-auto flex w-full max-w-6xl gap-10 px-5 py-8">
      <nav aria-label="Guide sections" className="sticky top-6 hidden h-fit w-56 shrink-0 text-sm lg:block">
        <p className="mb-2 font-bold">In this guide</p>
        <ul className="space-y-1.5">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-graphite hover:text-ink">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <article className="min-w-0 max-w-3xl flex-1 space-y-12">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">Guide for testers</h1>
          <p className="mt-2 text-graphite">
            Content creator reads your website, then makes videos and images of what you sell. A video goes through four steps: shot list, frames, draft,
            final. This guide walks through every screen in order. Each step says what to click, then what you should see.
          </p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <span className="flex items-center gap-2">
              <span className="rounded-sm bg-ok/10 px-1.5 py-px text-xs font-semibold text-ok">Expect</span>
              must happen. If it does not, report it.
            </span>
            <span className="flex items-center gap-2">
              <span className="rounded-sm bg-film/25 px-1.5 py-px text-xs font-semibold">Check</span>
              is your judgement. Note what you see.
            </span>
          </p>
        </header>

        <QaChecklist />

        <section id="new" className="space-y-3 rounded-lg border border-brand/30 bg-brand/5 p-5">
          <h2 className={h2}>What&apos;s new: test these first</h2>
          <p className="text-sm text-graphite">Added on 2 to 4 December 2026. Tick each off in your notes; anything that does not match is a bug to report.</p>
          <ol className="list-decimal space-y-2.5 pl-5 text-sm">
            {(
              [
                [
                  "Several brands",
                  <>
                    {b("Brands")} lists every brand: add one, {b("Use")}, {b("Edit")} or {b("Delete")} it. Switch the brand you are working on at the top of
                    the side menu; Home, Brand and everything new you make use it. Run {b("0008_brands_folders_keys.sql")} in Supabase first.
                  </>,
                  null,
                ],
                [
                  "Library by brand, with folders",
                  <>
                    Pick a brand, or {b("All brands")} for one section per brand. Videos and images are shown apart. {b("+ New folder")} makes a folder for
                    the brand; open any piece and choose its {b("Folder")} or {b("Brand")} at the bottom of the panel.
                  </>,
                  null,
                ],
                [
                  "Logs",
                  <>{b("Setup > Logs")}: everything done in the app by day, and every AI call with its model, cost and any error. Filter by brand or search.</>,
                  null,
                ],
                [
                  "API keys and your own models",
                  <>
                    {b("Setup > API keys")}: add, check, replace or remove the key for each AI service, including {b("fal.ai")} (one key, many models) and any
                    Seedance-style service. On {b("Models")}, {b("Edit")} any model&apos;s price, name or API name, hide it, or {b("Add a model")}.
                  </>,
                  null,
                ],
                [
                  "Text on images",
                  <>
                    On a picked image, open {b("Add text, free")}, type a headline and a smaller line, choose where and the style, and click{" "}
                    {b("Put it on the image")}. A new version appears with the text spelled exactly as typed; the original stays.
                  </>,
                  null,
                ],
                [
                  "Brand voice and completeness",
                  <>
                    Brand shows how complete it is, and has two new sections: {b("Voice")} (words you like, words you never use) and{" "}
                    {b("Competition")} (what makes you different, competitors). Reading the website fills the first of each. Run{" "}
                    {b("0007_brand_voice.sql")} in Supabase first, or saving the brand fails.
                  </>,
                  null,
                ],
                [
                  "Spend meter",
                  <>At the bottom of the side menu: spent this month and today. It updates as you move between pages and links to Insights.</>,
                  null,
                ],
                [
                  "Plan this week for me",
                  <>
                    On {b("This week")}, click {b("Plan this week for me")}. Choose how many images and videos, which products, a theme and where to post, then click{" "}
                    {b("Plan the week")}. Each post is made from a product with a different angle, gets a caption, and lands on the week as{" "}
                    {b("Needs approval")}. Videos stop at the frames. Check the price line before you click: it is real money.
                  </>,
                  null,
                ],
                [
                  "Review one by one",
                  <>
                    A new image post opens a full-size review by itself: {b("Keep")} (→) or {b("Discard")} (←), or swipe. Keeping exactly one makes it the image.
                    On a video, {b("Review N frames one by one")} approves (→) or redoes (←) each frame; type a change first to redo with it.
                  </>,
                  null,
                ],
                [
                  "Library panel",
                  <>
                    In {b("Assets")}, click anything to open a panel on the right: the preview, {b("Download")}, {b("Open in editor")}, the brief, and{" "}
                    {b("Share")}, which picks platforms, a date and time, writes a caption with AI, and schedules it.
                  </>,
                  null,
                ],
                [
                  "Home and Library",
                  <>
                    {b("Dashboard")} is now where you make things, with angle buttons such as {b("Offer")}, {b("Customer story")} and {b("Mood")}, and your recent work
                    underneath. The old Videos list is now {b("Assets")}. While a brand is incomplete, Create shows what is still missing.
                  </>,
                  "new-video",
                ],
                [
                  "Create from the website",
                  <>
                    {b("Read website")} on Brand now finds what the business sells, with photos from the site. {b("Dashboard")} is where you make things: pick an item, optionally an angle, then{" "}
                    {b("Make a video")} or {b("Make an image")}. A video goes straight from storyboard to frames for you to approve.
                  </>,
                  "new-video",
                ],
                ["Images", <>Make an image of an item, then one as a 9:16 story with an offer.</>, "image-post"],
                [
                  "Kling balance",
                  <>On {b("Models")}, the box at the top shows what is left on the Kling account after the last Kling clip.</>,
                  "videos-and-models",
                ],
                [
                  "Finished videos and images",
                  <>
                    On {b("Assets")}, the {b("All")}, {b("Finished")} and {b("In progress")} tabs show the right counts. A finished video plays from the list with Download and
                    Schedule a post; a finished image opens whole. An unfinished one says &ldquo;Not finished, step N of 4&rdquo; and opens its steps.
                  </>,
                  null,
                ],
                [
                  "The video you are copying",
                  <>
                    Open a video made with {b("Copy a video")}. On step {b("1 Shot list")}, the right panel starts with {b("The video you are copying")}, and the uploaded ad plays
                    there.
                  </>,
                  null,
                ],
                ["Campaigns and the calendar", <>Create a campaign, fill it with posts, edit and schedule one.</>, "calendar"],
                ["This week, Brand and Insights", <>Read a website into Brand, review and approve posts on This week, then check Insights.</>, "week-brand-insights"],
                [
                  "Coming soon options",
                  <>
                    &ldquo;Post automatically&rdquo; in the post editor and campaign planner is greyed out with a Coming soon label and
                    cannot be clicked.
                  </>,
                  null,
                ],
              ] as [string, ReactNode, string | null][]
            ).map(([title, body, link]) => (
              <li key={title}>
                <span className="font-semibold">{title}.</span> <span className="text-graphite">{body}</span>
                {link && (
                  <>
                    {" "}
                    <a href={`#${link}`} className="font-medium text-brand underline">
                      Steps
                    </a>
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section id="before" className="space-y-4">
          <h2 className={h2}>Before you start</h2>
          <div className="overflow-x-auto border-y border-line">
            <table className="w-full text-sm">
              <tbody>
                {(
                  [
                    ["Address", <>https://content-creator-five-gray.vercel.app</>],
                    ["Sign-in", <>Ask Chris for the email and password of the test account.</>],
                    ["Browser", <>Chrome on a laptop or desktop.</>],
                    ["A website", <>The business website, for example https://flow-jungle-website.vercel.app</>],
                    ["An ad video", <>Optional, only for copying an ad: a short vertical MP4, 10 to 30 seconds, under 50 MB.</>],
                    ["A logo", <>Optional. A PNG with a transparent background works best.</>],
                  ] as [string, ReactNode][]
                ).map(([name, detail], i) => (
                  <tr key={name}>
                    <th scope="row" className={`${i ? td : "px-3 py-2.5 align-top"} w-36 text-left font-semibold`}>
                      {name}
                    </th>
                    <td className={i ? td : "px-3 py-2.5"}>{detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="pt-2 text-base font-semibold">Which buttons spend real money</h3>
          <p className="text-sm text-graphite">
            Every button that costs money shows the price on it before you press it. Use the free option unless a test says otherwise.
          </p>
          <div className="overflow-x-auto border-y border-line">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={th}>Action</th>
                  <th className={th}>Cost</th>
                  <th className={th}>Free option</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className={td}>Reading a video or idea into a shot list</td>
                  <td className={td}>About $0.03 each time</td>
                  <td className={td}>None</td>
                </tr>
                <tr>
                  <td className={td}>Making a frame with GPT Image 2</td>
                  <td className={td}>About $0.04 a frame</td>
                  <td className={td}>Choose {b("Placeholder cards")} under &ldquo;Frames made by&rdquo;</td>
                </tr>
                <tr>
                  <td className={td}>Making a clip with Kling 3.0</td>
                  <td className={td}>$0.084 a second at 720p, $0.112 at 1080p, 3 seconds minimum</td>
                  <td className={td}>Choose {b("Moving stills")} under &ldquo;Draft made by&rdquo; and &ldquo;Final made by&rdquo;</td>
                </tr>
                <tr>
                  <td className={td}>Joining the final clips</td>
                  <td className={td}>Free</td>
                  <td className={td} />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-sm text-graphite">
            A full run on the free options costs about $0.03. A full run on the paid options for a 6-shot, 20-second video costs roughly $0.25 for frames,
            $1.70 for the draft and $2.25 for a 1080p final.
          </p>
          <p className="rounded-md border border-film bg-film/15 px-3 py-2 text-sm">
            Kling has not yet produced a real clip in this tool. The first paid Kling clip is itself a test: if it fails, report the red message exactly as
            shown.
          </p>
        </section>

        <section id="where" className="space-y-4">
          <h2 className={h2}>Where everything is</h2>
          <p className="text-sm text-graphite">
            The side menu on the left is on every screen (a bar across the top on a phone). {b("Dashboard")} is where you make a video or an image,{" "}
            {b("Assets")} lists everything made, {b("This week")} lists posts to approve, {b("Calendar")} and {b("Campaigns")} plan where finished videos
            are posted, {b("Brand")} holds what the AI knows about the business, {b("Insights")} shows spend and activity, {b("Models")} shows prices, and{" "}
            {b("Guide")} opens this page.
          </p>
          <div className="overflow-x-auto border-y border-line">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={th}>Screen</th>
                  <th className={th}>How to get there</th>
                  <th className={th}>What it is for</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className={td}>
                    <Link href="/login" className="font-semibold underline">
                      Sign in
                    </Link>
                  </td>
                  <td className={td}>Opens by itself when you are signed out</td>
                  <td className={td}>Email and password</td>
                </tr>
                <tr>
                  <td className={td}>
                    <Link href="/assets" className="font-semibold underline">
                      Library
                    </Link>
                  </td>
                  <td className={td}>Click {b("Assets")} in the side menu</td>
                  <td className={td}>Every video and image you have started, with its step and what it has cost</td>
                </tr>
                <tr>
                  <td className={td}>
                    <Link href="/" className="font-semibold underline">
                      Dashboard
                    </Link>
                  </td>
                  <td className={td}>Opens after signing in: brands, recent work, the week&apos;s posts and spend, across every brand</td>
                </tr>
                <tr>
                  <td className={td}>
                    <Link href="/create" className="font-semibold underline">
                      Create
                    </Link>
                  </td>
                  <td className={td}>Click {b("Create")} in the side menu, or {b("Make something")} on the Dashboard</td>
                  <td className={td}>Pick what the post is about and an angle, then make a video or an image</td>
                </tr>
                <tr>
                  <td className={td}>
                    <Link href="/calendar" className="font-semibold underline">
                      Calendar
                    </Link>
                  </td>
                  <td className={td}>Click {b("Calendar")} in the side menu</td>
                  <td className={td}>Every post by month, coloured by campaign</td>
                </tr>
                <tr>
                  <td className={td}>
                    <Link href="/campaigns" className="font-semibold underline">
                      Campaigns
                    </Link>
                  </td>
                  <td className={td}>Click {b("Campaigns")} in the side menu</td>
                  <td className={td}>Create a campaign and fill its dates with posts</td>
                </tr>
                <tr>
                  <td className={`${td} font-semibold`}>A video</td>
                  <td className={td}>Click a video in Assets</td>
                  <td className={td}>The four steps for that video</td>
                </tr>
                <tr>
                  <td className={td}>
                    <Link href="/models" className="font-semibold underline">
                      Models
                    </Link>
                  </td>
                  <td className={td}>Click {b("Models")} in the side menu</td>
                  <td className={td}>Prices, and which services are connected</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-sm text-graphite">
            Inside a video, the four steps sit in a row beside its name: {b("1 Shot list")}, {b("2 Frames")}, {b("3 Draft")}, {b("4 Final")}. The step you
            are on is dark. A step you have not reached is greyed out and cannot be clicked. You can always click back to an earlier step.
          </p>
          <p className="text-sm text-graphite">Each video screen has three areas:</p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-graphite">
            <li>
              {b("The dark strip")} across the middle shows one picture or clip per shot, left to right. Scroll sideways if there are many shots.
            </li>
            <li>
              {b("Under the strip")} are the controls for each shot, lined up below its picture.
            </li>
            <li>
              {b("The panel on the right")} explains the current step, holds the blue button that moves to the next step, and shows &ldquo;Spent on this
              video&rdquo;.
            </li>
          </ul>
        </section>

        {TESTS.map((test, n) => (
          <section key={test.id} id={test.id} className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className={h2}>
                Test {n + 1}: {test.title}
              </h2>
              <p className="text-sm font-medium text-graphite">{test.cost}</p>
            </div>
            {test.intro && <p className="text-sm text-graphite">{test.intro}</p>}
            <ol className="space-y-px overflow-hidden rounded-md border border-line bg-line">
              {test.steps.map((step, i) => (
                <li key={i} className="flex gap-4 bg-sheet px-4 py-3.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{step.action}</p>
                    {step.expect && <Outcomes kind="Expect" items={step.expect} />}
                    {step.check && <Outcomes kind="Check" items={step.check} />}
                  </div>
                </li>
              ))}
            </ol>
            {test.also && (
              <div className="text-sm text-graphite">
                <p className="font-semibold text-ink">Also try once</p>
                <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
                  {test.also.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ))}

        <section id="limits" className="space-y-3">
          <h2 className={h2}>Known limits, not bugs</h2>
          <p className="text-sm text-graphite">These are not built yet or work this way on purpose. There is no need to report them.</p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-graphite">
            {LIMITS.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>

        <section id="report" className="space-y-3">
          <h2 className={h2}>Reporting a problem</h2>
          <p className="text-sm text-graphite">Send each problem to Chris as its own message, with these six things:</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-graphite">
            <li>
              {b("Where.")} The test and step number from this guide, for example &ldquo;Test 4, step 3&rdquo;.
            </li>
            <li>
              {b("Which video and shot.")} The video&apos;s name and the shot number.
            </li>
            <li>
              {b("What you did.")} The last button you clicked and what you typed.
            </li>
            <li>
              {b("What you expected and what happened.")} One sentence each.
            </li>
            <li>
              {b("The red message.")} Copy its words exactly. Red messages appear in a bar under the step row, or in red under a shot.
            </li>
            <li>
              {b("A screenshot and the time.")} The whole browser window, plus the time it happened, so it can be matched to the server&apos;s records.
            </li>
          </ol>
          <p className="text-sm text-graphite">
            For a picture that looks wrong, such as a product drawn the wrong length, send the frame and the product photo side by side.
          </p>
        </section>
      </article>
    </div>
  );
}
