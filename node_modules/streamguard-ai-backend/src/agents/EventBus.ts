import { EventEmitter } from 'events';

/**
 * Internal event bus for inter-agent communication.
 * Agents emit events; the orchestrator and WebSocket server listen.
 */
export class EventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
  }
}

export const globalEventBus = new EventBus();
