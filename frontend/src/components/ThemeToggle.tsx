import { useTheme } from '../lib/prefs'
import Icon from './Icon'

/** Header button: switches Editor (dark) and Paper (light). The icon shows the theme you will get. */
export default function ThemeToggle() {
  const [theme, toggle] = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      className="grid size-11 place-items-center rounded-md text-muted hover:text-text"
    >
      <Icon name={next === 'light' ? 'sun' : 'moon'} size={20} />
    </button>
  )
}
