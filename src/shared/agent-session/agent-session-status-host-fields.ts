import type { NativeChatTask } from '../native-chat/input/task-lists/native-chat-task-list'
import type { AgentSessionStatusPermissionFields } from './options/permissions/agent-session-status-permission-fields'

/** Latest step list from the session's own todowrite. Absent when it has none, and from older hosts. */
export type AgentSessionStatusTaskSteps = {
  taskSteps?: readonly NativeChatTask[]
}

export type AgentSessionStatusHostFields = AgentSessionStatusPermissionFields &
  AgentSessionStatusTaskSteps
