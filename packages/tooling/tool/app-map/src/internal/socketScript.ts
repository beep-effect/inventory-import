/**
 * Document code installed before page scripts. This realm never receives the transport or its credentials.
 * @packageDocumentation
 */

/**
 * Install the stand-in in this document, including inherited about:blank documents.
 * @category constants
 */
export const socketScript = `(() => {
  const sockets = new Map()
  const post = globalThis.__mapSocketRequest
  const bytes = new TextEncoder()
  const syntax = message => new DOMException(message, "SyntaxError")
  class WebSocket extends EventTarget {
    #id
    #url
    #state = 0
    #buffered = 0
    #binary = "blob"
    #protocol = ""
    #extensions = ""
    constructor(address, protocols = []) {
      super()
      if (!arguments.length) throw new TypeError("A WebSocket URL is required")
      let url
      try { url = new URL(address, document.baseURI) } catch { throw syntax("Invalid socket URL") }
      if (url.protocol === "http:") url.protocol = "ws:"
      if (url.protocol === "https:") url.protocol = "wss:"
      if (!["ws:", "wss:"].includes(url.protocol) || url.href.includes("#") || url.username || url.password)
        throw syntax("Invalid socket URL")
      const offered = typeof protocols === "string" ? [protocols] : Array.from(protocols, String)
      if (new Set(offered).size !== offered.length || offered.some(p => !/^[!#$%&'*+.^_\x60|~0-9A-Za-z-]+$/.test(p)))
        throw syntax("Invalid socket protocol")
      this.#url = url.href
      this.#id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("")
      sockets.set(this.#id, event => this.#accept(event))
      this.#post({_tag:"Open", url:this.#url, protocols:offered})
    }
    get url(){ return this.#url }
    get readyState(){ return this.#state }
    get bufferedAmount(){ return this.#buffered }
    get protocol(){ return this.#protocol }
    get extensions(){ return this.#extensions }
    get binaryType(){ return this.#binary }
    set binaryType(type){ if (type === "blob" || type === "arraybuffer") this.#binary = type }
    get [Symbol.toStringTag](){ return "WebSocket" }
    #post(command, size = 0) {
      Promise.resolve().then(() => post({...command, id:this.#id})).then(accepted => {
        if (!accepted) throw new Error("Socket owner refused the command")
        this.#buffered -= size
      }).catch(() => {
        this.#accept({type:"error"})
        this.#accept({type:"close",code:1006, reason:"", clean:false})
      })
    }
    send(data) {
      if (!arguments.length) throw new TypeError("WebSocket.send requires data")
      if (this.#state === 0) throw new DOMException("Socket is connecting", "InvalidStateError")
      const binary = data instanceof Blob || data instanceof ArrayBuffer || ArrayBuffer.isView(data)
      const text = binary ? "" : String(data)
      const size = binary ? data.size ?? data.byteLength : bytes.encode(text).length
      this.#buffered += size
      if (this.#state === 1) this.#post(binary ? {_tag:"Binary"} : {_tag:"Text",data:text}, size)
    }
    close(code, reason = "") {
      const omitted = code === undefined
      code = omitted ? 1000 : Number(code)
      reason = String(reason)
      if (code !== 1000 && !(Number.isInteger(code) && code >= 3000 && code <= 4999))
        throw new DOMException("Invalid close code", "InvalidAccessError")
      if (bytes.encode(reason).length > 123) throw syntax("Close reason exceeds 123 bytes")
      if (this.#state >= 2) return
      const connecting = this.#state === 0
      this.#state = 2
      this.#post({_tag:"Close",code:omitted && !reason ? 1005 : code,reason})
      if (connecting) queueMicrotask(() => {
        this.#accept({type:"error"})
        this.#accept({type:"close", code:1006, reason:"", clean:false})
      })
    }
    #accept(event) {
      if (this.#state === 3) return
      if (event.type === "open" && this.#state === 0) {
        this.#state = 1
        this.#protocol = event.protocol
        this.#extensions = event.extensions
        this.dispatchEvent(new Event("open"))
      } else if (event.type === "message" && this.#state === 1) {
        let data = event.data
        if (event.binary) {
          const array = Uint8Array.from(atob(data), char => char.charCodeAt(0))
          data = this.#binary === "blob" ? new Blob([array]) : array.buffer
        }
        this.dispatchEvent(new MessageEvent("message", {data, origin:new URL(this.#url).origin}))
      } else if (event.type === "error") {
        this.dispatchEvent(new Event("error"))
      } else if (event.type === "close") {
        sockets.delete(this.#id)
        this.#state = 3
        this.dispatchEvent(new CloseEvent("close", {code:event.code, reason:event.reason, wasClean:event.clean}))
      }
    }
  }
  Object.defineProperty(globalThis, "WebSocket", {value:WebSocket, writable:true, configurable:false})
  for (const [name,value] of Object.entries({CONNECTING:0, OPEN:1, CLOSING:2, CLOSED:3})) {
    for (const object of [WebSocket, WebSocket.prototype])
      Object.defineProperty(object, name, {value, enumerable:true})
  }
  for (const type of ["open","message","error","close"]) {
    const listeners = new WeakMap()
    Object.defineProperty(WebSocket.prototype,"on" + type,{
      enumerable:true,
      get(){ return listeners.get(this)?.value ?? null },
      set(value) {
        let entry = listeners.get(this)
        if (!entry) {
          entry = {value:null}
          listeners.set(this,entry)
          this.addEventListener(type,event => entry.value?.call(this,event))
        }
        entry.value = typeof value === "function" ? value : null
      }
    })
  }
  Object.defineProperty(globalThis, "__mapSocketReceiver", {value:id => sockets.get(id)})
})()`
