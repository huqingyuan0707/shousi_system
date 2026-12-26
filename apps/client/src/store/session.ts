import { create } from 'zustand'
import { getToken, getUser, setToken, setUser } from '../services/api'

type SessionState = {
  token: string
  user: any
  setSession: (token: string, user: any) => void
  clear: () => void
}

export const useSession = create<SessionState>((set) => ({
  token: getToken(),
  user: getUser(),
  setSession: (token, user) => {
    setToken(token)
    setUser(user)
    set({ token, user })
  },
  clear: () => {
    setToken('')
    setUser(null)
    set({ token: '', user: null })
  }
}))
