# Capstone Landing Page → Vercel Link
### Simple Guide Using Codex

**Goal:** Build a landing page for your capstone idea and get a live link you can share.

**How it works:** You don't write code. You type the prompts below into Codex and follow what it tells you.

**Group roles:** One person types (the "driver"). Everyone else helps with ideas and checks the page. Only the driver uses Codex, so the rest of your accounts stay available as backups.

---

## Step 1: Plan Your Idea (10 minutes)

As a group, decide:

1. **Product name:** What is your capstone idea called?
2. **Customer:** Who is it for?
3. **Problem:** What problem does it solve?
4. **Look:** Colors and style (example: "clean, navy and white")

---

## Step 2: Get Ready (10 minutes)

1. On your Desktop, create a new folder called **capstone-page** (lowercase, no spaces)
2. Open that folder in **VS Code**
3. Start **Codex** the same way you did in the setup guide
4. Create a free account at **vercel.com** (easiest: click **Sign Up** and continue with GitHub or Google). You'll need it in Step 6.

If Codex asks for permission to create files or run things, choose **Yes / Allow**.

### Choose Your Model: GPT-5.6 Terra, Medium

This keeps Codex smart enough for a great page without running out of usage.

1. In the Codex chat box, type **/model** and press **Enter**
2. A menu appears. Use the arrow keys to select **GPT-5.6 Terra** and press **Enter**
3. Next, choose the reasoning level **Medium** and press **Enter**
4. Codex will confirm the change. You're ready.

**Do not** choose Sol or Astra, turn on Fast mode, or ask Codex to create images. These use up your limit quickly.

**Got a usage warning later?** Repeat the steps above and pick **GPT-5.6 Luna** or **Low** reasoning, or switch to a teammate's laptop.

---

## Step 3: Build Your Page (25 minutes)

Fill in the **[brackets]** and paste this into Codex:

> Build a simple, modern, mobile-friendly landing page in this folder. The product is **[product name]**, which helps **[customer]** solve **[problem]**. Include a headline with a "Get Started" button, a problem and solution section, 3 features, 3 sample testimonials, a signup form that just shows "Thank you!" (don't save any data), and a footer. Use a **[look]** design. Don't generate images; use simple icons or emojis instead.

Wait until Codex says it's done.

---

## Step 4: See It on Your Computer (10 minutes)

Paste this into Codex:

> Run this page locally and give me the link to open it in my browser.

Open the link it gives you. You should see your page. 🎉

**Take a screenshot.** You'll submit it.

---

## Step 5: Make It Better (20 minutes)

Ask Codex for changes in plain English, **one at a time**. For example:

> Make the headline more persuasive.

> Change the colors to green and white.

> Add a frequently asked questions section.

> Make it look better on a phone.

Refresh your browser after each change.

---

## Step 6: Put It Online with Vercel (20 minutes)

Vercel is a free service that puts your page on the internet. Codex does the technical work; you just follow along.

**6.1 — Start the deployment.** Paste this into Codex:

> Deploy this page to Vercel so it's live on the internet. I'm not technical, so do all the steps for me and explain in simple words anything I need to do myself.

**6.2 — Log in when asked.** Codex will likely ask you to log in to Vercel.
- A browser window or a link will appear. Open it.
- Log in with the Vercel account you created in Step 2.
- When the page says you're logged in, go back to Codex.

If Codex seems stuck waiting, tell it:

> I finished logging in to Vercel. Please continue.

**6.3 — Answer Codex's questions.** Codex may ask about project settings. If you're unsure, say:

> Use the default settings for everything.

**6.4 — Get your final link.** When the first deployment finishes, paste:

> Now deploy it to production and give me the final public link.

You'll get a link ending in **.vercel.app**. This is your live website!

**6.5 — Test it.** Open the link on your phone. If it works there, it works for everyone.

**Changed something after deploying?** Tell Codex:

> Redeploy the latest version to Vercel production and give me the link.

**Something went wrong?** Tell Codex:

> The Vercel deployment didn't work. Explain the problem simply and fix it.

---

## Step 7: Submit (5 minutes)

1. Group name and members
2. Product name
3. Your **.vercel.app** link
4. Your screenshot from Step 4

---

## If Something Goes Wrong

Tell Codex what happened. For example:

> Something isn't working. Please find the problem and fix it.

Still stuck? **Raise your hand** and I'll come help your group.

**Reminder:** Never put passwords or private information on your page. Anything on Vercel is public.
