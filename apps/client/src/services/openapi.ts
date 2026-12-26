import type { paths } from '../api/schema'

export type ApiPaths = paths
export type MenuResponse = paths['/api/menu']['get'] extends { responses: { 200: { content: { 'application/json': infer R } } } } ? R : never
export type MetaResponse = paths['/api/meta']['get'] extends { responses: { 200: { content: { 'application/json': infer R } } } } ? R : never
