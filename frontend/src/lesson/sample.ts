export interface Item {
  text: string
  explanation: string
}

// shortcut: hard-coded sample until lessons come from the API (Phase 3/4)
export const SAMPLE_LESSON: { title: string; items: Item[] } = {
  title: 'Git basics (sample)',
  items: [
    { text: 'git status', explanation: 'Shows changed, staged and untracked files. Run it before every commit.' },
    { text: 'git add .', explanation: 'Stages every change in the current folder for the next commit.' },
    {
      text: 'git commit -m "Add login form"',
      explanation: 'Saves the staged changes as one commit with a short message saying what changed.',
    },
    {
      text: 'git switch -c feature/login',
      explanation: 'Creates a new branch and switches to it, so your work stays off main.',
    },
    { text: 'git push -u origin main', explanation: 'Uploads main to GitHub and remembers origin/main as its upstream.' },
  ],
}
