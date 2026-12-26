import React from 'react'

export function View({ children, className, style, onClick }: any) {
  return <div className={className} style={style} onClick={onClick}>{children}</div>
}
export function Text({ children, className, style, onClick }: any) {
  return <span className={className} style={style} onClick={onClick}>{children}</span>
}
export function Image({ src, className, style, mode }: any) {
  return <img src={src} className={className} style={{ objectFit: mode === 'aspectFill' ? 'cover' : 'contain', ...style }} />
}
export function ScrollView({ children, className, style }: any) {
  return <div className={className} style={{ overflow: 'auto', ...style }}>{children}</div>
}
export function Input({ className, value, placeholder, maxlength, onInput }: any) {
  return <input className={className} value={value} placeholder={placeholder} maxLength={maxlength} onChange={(e) => onInput && onInput({ detail: { value: e.target.value } })} />
}
export function Button({ children, className, onClick }: any) {
  return <button className={className} onClick={onClick}>{children}</button>
}
