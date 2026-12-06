import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)
import { configure } from '@testing-library/react'

// default 1 s is too tight when all test files run in parallel on a busy machine (or CI)
configure({ asyncUtilTimeout: 3000 })
