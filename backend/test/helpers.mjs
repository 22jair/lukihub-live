import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';

export function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });

  return { promise, resolve, reject };
}

export const gift = {
  type: 'gift',
  id: 'message:100',
  user: 'jair',
  giftId: '1',
  count: 1,
  name: 'Rosa',
};

export class FakeConnector extends EventEmitter {
  connectCalls = 0;
  disconnectCalls = 0;

  constructor({ onConnect, onDisconnect } = {}) {
    super();
    this.onConnect = onConnect;
    this.onDisconnect = onDisconnect;
    this.on('error', () => {});
  }

  subscribe(handlers) {
    for (const [name, handler] of Object.entries(handlers)) {
      this.on(name, handler);
    }

    return () => {
      for (const [name, handler] of Object.entries(handlers)) {
        this.off(name, handler);
      }
    };
  }

  async connect() {
    this.connectCalls++;
    await this.onConnect?.(this);
  }

  async disconnect() {
    this.disconnectCalls++;
    await this.onDisconnect?.(this);
  }
}

export class FakeSocket extends EventEmitter {
  readyState = 1;
  bufferedAmount = 0;
  messages = [];
  pings = 0;
  terminated = false;

  send(text) {
    if (this.failSend) {
      throw new Error('socket failed');
    }

    this.messages.push(JSON.parse(text));
  }

  ping() {
    this.pings++;
  }

  terminate() {
    this.terminated = true;
    this.readyState = 3;
    this.emit('close');
  }

  close(code, reason) {
    this.closeCode = code;
    this.closeReason = reason;
    this.readyState = 3;
    this.emit('close');
  }
}

export class FakeSocketServer extends EventEmitter {
  clients = new Set();
  closeCalls = 0;

  add(client) {
    this.clients.add(client);
    client.once('close', () => this.clients.delete(client));

    return client;
  }

  accept(client = new FakeSocket(), entry) {
    this.add(client);
    this.emit('connection', client, entry);

    return client;
  }

  handleUpgrade(request, socket, head, callback) {
    this.lastClient = this.add(new FakeSocket());
    callback(this.lastClient);
  }

  close(callback) {
    this.closeCalls++;
    callback(this.closeError);
  }
}

export class FakeHttpServer extends EventEmitter {
  listenCalls = 0;
  closeCalls = 0;
  listening = false;

  listen(port, host) {
    this.listenCalls++;
    this.port = port;
    this.host = host;

    queueMicrotask(() => {
      if (this.failStart) {
        this.emit('error', new Error('port busy'));
      } else {
        this.listening = true;
        this.emit('listening');
      }
    });
  }

  address() {
    return { address: this.host, port: this.port };
  }

  close(callback) {
    this.closeCalls++;
    this.listening = false;
    callback();
  }

  closeIdleConnections() {
    this.idleClosed = true;
  }
}

export function fakeTimers() {
  const intervals = new Map();

  return {
    intervals,

    setInterval(callback) {
      const id = Symbol();
      intervals.set(id, callback);

      return id;
    },

    clearInterval(id) {
      intervals.delete(id);
    },

    tick() {
      for (const callback of intervals.values()) {
        callback();
      }
    },
  };
}

function createResponse() {
  return {
    headers: {},

    setHeader(name, value) {
      this.headers[name] = value;
    },

    writeHead(code, values) {
      this.code = code;
      Object.assign(this.headers, values);
    },

    end(text = '') {
      this.body = text;
      this.writableEnded = true;
    },
  };
}

export async function request(
  handler,
  { method = 'GET', url = '/status', headers = {}, body = '', chunks } = {},
) {
  const input = Readable.from(chunks || [Buffer.from(body)]);
  input.method = method;
  input.url = url;
  input.headers = headers;

  const output = createResponse();
  await handler(input, output);

  return {
    ...output,
    data: output.body ? JSON.parse(output.body) : null,
    input,
  };
}
