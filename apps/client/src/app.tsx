import { PropsWithChildren } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { useLaunch } from '@tarojs/taro'
import { queryClient } from './query'
import './app.scss'

function App({ children }: PropsWithChildren) {
  useLaunch(() => {})
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

export default App
