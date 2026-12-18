var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);

// node_modules/xstate/dist/xstate-dev.development.cjs.js
var require_xstate_dev_development_cjs = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  function getGlobal() {
    if (typeof globalThis !== "undefined") {
      return globalThis;
    }
    if (typeof self !== "undefined") {
      return self;
    }
    if (typeof window !== "undefined") {
      return window;
    }
    if (typeof global !== "undefined") {
      return global;
    }
    {
      console.warn("XState could not find a global object in this environment. Please let the maintainers know and raise an issue here: https://github.com/statelyai/xstate/issues");
    }
  }
  function getDevTools() {
    const w = getGlobal();
    if (w.__xstate__) {
      return w.__xstate__;
    }
    return;
  }
  function registerService(service) {
    if (typeof window === "undefined") {
      return;
    }
    const devTools = getDevTools();
    if (devTools) {
      devTools.register(service);
    }
  }
  var devToolsAdapter = (service) => {
    if (typeof window === "undefined") {
      return;
    }
    const devTools = getDevTools();
    if (devTools) {
      devTools.register(service);
    }
  };
  exports.devToolsAdapter = devToolsAdapter;
  exports.getGlobal = getGlobal;
  exports.registerService = registerService;
});

// node_modules/xstate/dist/raise-3e76cf12.development.cjs.js
var require_raise_3e76cf12_development_cjs = __commonJS(function(exports) {
  var dist_xstateDev = require_xstate_dev_development_cjs();

  class Mailbox {
    constructor(_process) {
      this._process = _process;
      this._active = false;
      this._current = null;
      this._last = null;
    }
    start() {
      this._active = true;
      this.flush();
    }
    clear() {
      if (this._current) {
        this._current.next = null;
        this._last = this._current;
      }
    }
    enqueue(event) {
      const enqueued = {
        value: event,
        next: null
      };
      if (this._current) {
        this._last.next = enqueued;
        this._last = enqueued;
        return;
      }
      this._current = enqueued;
      this._last = enqueued;
      if (this._active) {
        this.flush();
      }
    }
    flush() {
      while (this._current) {
        const consumed = this._current;
        this._process(consumed.value);
        this._current = consumed.next;
      }
      this._last = null;
    }
  }
  var STATE_DELIMITER = ".";
  var TARGETLESS_KEY = "";
  var NULL_EVENT = "";
  var STATE_IDENTIFIER = "#";
  var WILDCARD = "*";
  var XSTATE_INIT = "xstate.init";
  var XSTATE_ERROR = "xstate.error";
  var XSTATE_STOP = "xstate.stop";
  function createAfterEvent(delayRef, id) {
    return {
      type: `xstate.after.${delayRef}.${id}`
    };
  }
  function createDoneStateEvent(id, output) {
    return {
      type: `xstate.done.state.${id}`,
      output
    };
  }
  function createDoneActorEvent(invokeId, output) {
    return {
      type: `xstate.done.actor.${invokeId}`,
      output,
      actorId: invokeId
    };
  }
  function createErrorActorEvent(id, error) {
    return {
      type: `xstate.error.actor.${id}`,
      error,
      actorId: id
    };
  }
  function createInitEvent(input) {
    return {
      type: XSTATE_INIT,
      input
    };
  }
  function reportUnhandledError(err) {
    setTimeout(() => {
      throw err;
    });
  }
  var symbolObservable = (() => typeof Symbol === "function" && Symbol.observable || "@@observable")();
  function matchesState(parentStateId, childStateId) {
    const parentStateValue = toStateValue(parentStateId);
    const childStateValue = toStateValue(childStateId);
    if (typeof childStateValue === "string") {
      if (typeof parentStateValue === "string") {
        return childStateValue === parentStateValue;
      }
      return false;
    }
    if (typeof parentStateValue === "string") {
      return parentStateValue in childStateValue;
    }
    return Object.keys(parentStateValue).every((key) => {
      if (!(key in childStateValue)) {
        return false;
      }
      return matchesState(parentStateValue[key], childStateValue[key]);
    });
  }
  function toStatePath(stateId) {
    if (isArray(stateId)) {
      return stateId;
    }
    const result = [];
    let segment = "";
    for (let i = 0;i < stateId.length; i++) {
      const char = stateId.charCodeAt(i);
      switch (char) {
        case 92:
          segment += stateId[i + 1];
          i++;
          continue;
        case 46:
          result.push(segment);
          segment = "";
          continue;
      }
      segment += stateId[i];
    }
    result.push(segment);
    return result;
  }
  function toStateValue(stateValue) {
    if (isMachineSnapshot(stateValue)) {
      return stateValue.value;
    }
    if (typeof stateValue !== "string") {
      return stateValue;
    }
    const statePath = toStatePath(stateValue);
    return pathToStateValue(statePath);
  }
  function pathToStateValue(statePath) {
    if (statePath.length === 1) {
      return statePath[0];
    }
    const value = {};
    let marker = value;
    for (let i = 0;i < statePath.length - 1; i++) {
      if (i === statePath.length - 2) {
        marker[statePath[i]] = statePath[i + 1];
      } else {
        const previous = marker;
        marker = {};
        previous[statePath[i]] = marker;
      }
    }
    return value;
  }
  function mapValues(collection, iteratee) {
    const result = {};
    const collectionKeys = Object.keys(collection);
    for (let i = 0;i < collectionKeys.length; i++) {
      const key = collectionKeys[i];
      result[key] = iteratee(collection[key], key, collection, i);
    }
    return result;
  }
  function toArrayStrict(value) {
    if (isArray(value)) {
      return value;
    }
    return [value];
  }
  function toArray(value) {
    if (value === undefined) {
      return [];
    }
    return toArrayStrict(value);
  }
  function resolveOutput(mapper, context, event, self2) {
    if (typeof mapper === "function") {
      return mapper({
        context,
        event,
        self: self2
      });
    }
    if (!!mapper && typeof mapper === "object" && Object.values(mapper).some((val) => typeof val === "function")) {
      console.warn(`Dynamically mapping values to individual properties is deprecated. Use a single function that returns the mapped object instead.
Found object containing properties whose values are possibly mapping functions: ${Object.entries(mapper).filter(([, value]) => typeof value === "function").map(([key, value]) => `
 - ${key}: ${value.toString().replace(/\n\s*/g, "")}`).join("")}`);
    }
    return mapper;
  }
  function isArray(value) {
    return Array.isArray(value);
  }
  function isErrorActorEvent(event) {
    return event.type.startsWith("xstate.error.actor");
  }
  function toTransitionConfigArray(configLike) {
    return toArrayStrict(configLike).map((transitionLike) => {
      if (typeof transitionLike === "undefined" || typeof transitionLike === "string") {
        return {
          target: transitionLike
        };
      }
      return transitionLike;
    });
  }
  function normalizeTarget(target) {
    if (target === undefined || target === TARGETLESS_KEY) {
      return;
    }
    return toArray(target);
  }
  function toObserver(nextHandler, errorHandler, completionHandler) {
    const isObserver = typeof nextHandler === "object";
    const self2 = isObserver ? nextHandler : undefined;
    return {
      next: (isObserver ? nextHandler.next : nextHandler)?.bind(self2),
      error: (isObserver ? nextHandler.error : errorHandler)?.bind(self2),
      complete: (isObserver ? nextHandler.complete : completionHandler)?.bind(self2)
    };
  }
  function createInvokeId(stateNodeId, index) {
    return `${index}.${stateNodeId}`;
  }
  function resolveReferencedActor(machine, src) {
    const match = src.match(/^xstate\.invoke\.(\d+)\.(.*)/);
    if (!match) {
      return machine.implementations.actors[src];
    }
    const [, indexStr, nodeId] = match;
    const node = machine.getStateNodeById(nodeId);
    const invokeConfig = node.config.invoke;
    return (Array.isArray(invokeConfig) ? invokeConfig[indexStr] : invokeConfig).src;
  }
  function getAllOwnEventDescriptors(snapshot) {
    return [...new Set([...snapshot._nodes.flatMap((sn) => sn.ownEvents)])];
  }
  function matchesEventDescriptor(eventType, descriptor) {
    if (descriptor === eventType) {
      return true;
    }
    if (descriptor === WILDCARD) {
      return true;
    }
    if (!descriptor.endsWith(".*")) {
      return false;
    }
    if (/.*\*.+/.test(descriptor)) {
      console.warn(`Wildcards can only be the last token of an event descriptor (e.g., "event.*") or the entire event descriptor ("*"). Check the "${descriptor}" event.`);
    }
    const partialEventTokens = descriptor.split(".");
    const eventTokens = eventType.split(".");
    for (let tokenIndex = 0;tokenIndex < partialEventTokens.length; tokenIndex++) {
      const partialEventToken = partialEventTokens[tokenIndex];
      const eventToken = eventTokens[tokenIndex];
      if (partialEventToken === "*") {
        const isLastToken = tokenIndex === partialEventTokens.length - 1;
        if (!isLastToken) {
          console.warn(`Infix wildcards in transition events are not allowed. Check the "${descriptor}" transition.`);
        }
        return isLastToken;
      }
      if (partialEventToken !== eventToken) {
        return false;
      }
    }
    return true;
  }
  function createScheduledEventId(actorRef, id) {
    return `${actorRef.sessionId}.${id}`;
  }
  var idCounter = 0;
  function createSystem(rootActor, options) {
    const children = new Map;
    const keyedActors = new Map;
    const reverseKeyedActors = new WeakMap;
    const inspectionObservers = new Set;
    const timerMap = {};
    const {
      clock,
      logger
    } = options;
    const scheduler = {
      schedule: (source, target, event, delay, id = Math.random().toString(36).slice(2)) => {
        const scheduledEvent = {
          source,
          target,
          event,
          delay,
          id,
          startedAt: Date.now()
        };
        const scheduledEventId = createScheduledEventId(source, id);
        system._snapshot._scheduledEvents[scheduledEventId] = scheduledEvent;
        const timeout = clock.setTimeout(() => {
          delete timerMap[scheduledEventId];
          delete system._snapshot._scheduledEvents[scheduledEventId];
          system._relay(source, target, event);
        }, delay);
        timerMap[scheduledEventId] = timeout;
      },
      cancel: (source, id) => {
        const scheduledEventId = createScheduledEventId(source, id);
        const timeout = timerMap[scheduledEventId];
        delete timerMap[scheduledEventId];
        delete system._snapshot._scheduledEvents[scheduledEventId];
        if (timeout !== undefined) {
          clock.clearTimeout(timeout);
        }
      },
      cancelAll: (actorRef) => {
        for (const scheduledEventId in system._snapshot._scheduledEvents) {
          const scheduledEvent = system._snapshot._scheduledEvents[scheduledEventId];
          if (scheduledEvent.source === actorRef) {
            scheduler.cancel(actorRef, scheduledEvent.id);
          }
        }
      }
    };
    const sendInspectionEvent = (event) => {
      if (!inspectionObservers.size) {
        return;
      }
      const resolvedInspectionEvent = {
        ...event,
        rootId: rootActor.sessionId
      };
      inspectionObservers.forEach((observer) => observer.next?.(resolvedInspectionEvent));
    };
    const system = {
      _snapshot: {
        _scheduledEvents: (options?.snapshot && options.snapshot.scheduler) ?? {}
      },
      _bookId: () => `x:${idCounter++}`,
      _register: (sessionId, actorRef) => {
        children.set(sessionId, actorRef);
        return sessionId;
      },
      _unregister: (actorRef) => {
        children.delete(actorRef.sessionId);
        const systemId = reverseKeyedActors.get(actorRef);
        if (systemId !== undefined) {
          keyedActors.delete(systemId);
          reverseKeyedActors.delete(actorRef);
        }
      },
      get: (systemId) => {
        return keyedActors.get(systemId);
      },
      getAll: () => {
        return Object.fromEntries(keyedActors.entries());
      },
      _set: (systemId, actorRef) => {
        const existing = keyedActors.get(systemId);
        if (existing && existing !== actorRef) {
          throw new Error(`Actor with system ID '${systemId}' already exists.`);
        }
        keyedActors.set(systemId, actorRef);
        reverseKeyedActors.set(actorRef, systemId);
      },
      inspect: (observerOrFn) => {
        const observer = toObserver(observerOrFn);
        inspectionObservers.add(observer);
        return {
          unsubscribe() {
            inspectionObservers.delete(observer);
          }
        };
      },
      _sendInspectionEvent: sendInspectionEvent,
      _relay: (source, target, event) => {
        system._sendInspectionEvent({
          type: "@xstate.event",
          sourceRef: source,
          actorRef: target,
          event
        });
        target._send(event);
      },
      scheduler,
      getSnapshot: () => {
        return {
          _scheduledEvents: {
            ...system._snapshot._scheduledEvents
          }
        };
      },
      start: () => {
        const scheduledEvents = system._snapshot._scheduledEvents;
        system._snapshot._scheduledEvents = {};
        for (const scheduledId in scheduledEvents) {
          const {
            source,
            target,
            event,
            delay,
            id
          } = scheduledEvents[scheduledId];
          scheduler.schedule(source, target, event, delay, id);
        }
      },
      _clock: clock,
      _logger: logger
    };
    return system;
  }
  exports.executingCustomAction = false;
  var $$ACTOR_TYPE = 1;
  var ProcessingStatus = /* @__PURE__ */ function(ProcessingStatus) {
    ProcessingStatus[ProcessingStatus["NotStarted"] = 0] = "NotStarted";
    ProcessingStatus[ProcessingStatus["Running"] = 1] = "Running";
    ProcessingStatus[ProcessingStatus["Stopped"] = 2] = "Stopped";
    return ProcessingStatus;
  }({});
  var defaultOptions = {
    clock: {
      setTimeout: (fn, ms) => {
        return setTimeout(fn, ms);
      },
      clearTimeout: (id) => {
        return clearTimeout(id);
      }
    },
    logger: console.log.bind(console),
    devTools: false
  };

  class Actor {
    constructor(logic, options) {
      this.logic = logic;
      this._snapshot = undefined;
      this.clock = undefined;
      this.options = undefined;
      this.id = undefined;
      this.mailbox = new Mailbox(this._process.bind(this));
      this.observers = new Set;
      this.eventListeners = new Map;
      this.logger = undefined;
      this._processingStatus = ProcessingStatus.NotStarted;
      this._parent = undefined;
      this._syncSnapshot = undefined;
      this.ref = undefined;
      this._actorScope = undefined;
      this.systemId = undefined;
      this.sessionId = undefined;
      this.system = undefined;
      this._doneEvent = undefined;
      this.src = undefined;
      this._deferred = [];
      const resolvedOptions = {
        ...defaultOptions,
        ...options
      };
      const {
        clock,
        logger,
        parent,
        syncSnapshot,
        id,
        systemId,
        inspect
      } = resolvedOptions;
      this.system = parent ? parent.system : createSystem(this, {
        clock,
        logger
      });
      if (inspect && !parent) {
        this.system.inspect(toObserver(inspect));
      }
      this.sessionId = this.system._bookId();
      this.id = id ?? this.sessionId;
      this.logger = options?.logger ?? this.system._logger;
      this.clock = options?.clock ?? this.system._clock;
      this._parent = parent;
      this._syncSnapshot = syncSnapshot;
      this.options = resolvedOptions;
      this.src = resolvedOptions.src ?? logic;
      this.ref = this;
      this._actorScope = {
        self: this,
        id: this.id,
        sessionId: this.sessionId,
        logger: this.logger,
        defer: (fn) => {
          this._deferred.push(fn);
        },
        system: this.system,
        stopChild: (child) => {
          if (child._parent !== this) {
            throw new Error(`Cannot stop child actor ${child.id} of ${this.id} because it is not a child`);
          }
          child._stop();
        },
        emit: (emittedEvent) => {
          const listeners = this.eventListeners.get(emittedEvent.type);
          const wildcardListener = this.eventListeners.get("*");
          if (!listeners && !wildcardListener) {
            return;
          }
          const allListeners = [...listeners ? listeners.values() : [], ...wildcardListener ? wildcardListener.values() : []];
          for (const handler of allListeners) {
            try {
              handler(emittedEvent);
            } catch (err) {
              reportUnhandledError(err);
            }
          }
        },
        actionExecutor: (action) => {
          const exec = () => {
            this._actorScope.system._sendInspectionEvent({
              type: "@xstate.action",
              actorRef: this,
              action: {
                type: action.type,
                params: action.params
              }
            });
            if (!action.exec) {
              return;
            }
            const saveExecutingCustomAction = exports.executingCustomAction;
            try {
              exports.executingCustomAction = true;
              action.exec(action.info, action.params);
            } finally {
              exports.executingCustomAction = saveExecutingCustomAction;
            }
          };
          if (this._processingStatus === ProcessingStatus.Running) {
            exec();
          } else {
            this._deferred.push(exec);
          }
        }
      };
      this.send = this.send.bind(this);
      this.system._sendInspectionEvent({
        type: "@xstate.actor",
        actorRef: this
      });
      if (systemId) {
        this.systemId = systemId;
        this.system._set(systemId, this);
      }
      this._initState(options?.snapshot ?? options?.state);
      if (systemId && this._snapshot.status !== "active") {
        this.system._unregister(this);
      }
    }
    _initState(persistedState) {
      try {
        this._snapshot = persistedState ? this.logic.restoreSnapshot ? this.logic.restoreSnapshot(persistedState, this._actorScope) : persistedState : this.logic.getInitialSnapshot(this._actorScope, this.options?.input);
      } catch (err) {
        this._snapshot = {
          status: "error",
          output: undefined,
          error: err
        };
      }
    }
    update(snapshot, event) {
      this._snapshot = snapshot;
      let deferredFn;
      while (deferredFn = this._deferred.shift()) {
        try {
          deferredFn();
        } catch (err) {
          this._deferred.length = 0;
          this._snapshot = {
            ...snapshot,
            status: "error",
            error: err
          };
        }
      }
      switch (this._snapshot.status) {
        case "active":
          for (const observer of this.observers) {
            try {
              observer.next?.(snapshot);
            } catch (err) {
              reportUnhandledError(err);
            }
          }
          break;
        case "done":
          for (const observer of this.observers) {
            try {
              observer.next?.(snapshot);
            } catch (err) {
              reportUnhandledError(err);
            }
          }
          this._stopProcedure();
          this._complete();
          this._doneEvent = createDoneActorEvent(this.id, this._snapshot.output);
          if (this._parent) {
            this.system._relay(this, this._parent, this._doneEvent);
          }
          break;
        case "error":
          this._error(this._snapshot.error);
          break;
      }
      this.system._sendInspectionEvent({
        type: "@xstate.snapshot",
        actorRef: this,
        event,
        snapshot
      });
    }
    subscribe(nextListenerOrObserver, errorListener, completeListener) {
      const observer = toObserver(nextListenerOrObserver, errorListener, completeListener);
      if (this._processingStatus !== ProcessingStatus.Stopped) {
        this.observers.add(observer);
      } else {
        switch (this._snapshot.status) {
          case "done":
            try {
              observer.complete?.();
            } catch (err) {
              reportUnhandledError(err);
            }
            break;
          case "error": {
            const err = this._snapshot.error;
            if (!observer.error) {
              reportUnhandledError(err);
            } else {
              try {
                observer.error(err);
              } catch (err) {
                reportUnhandledError(err);
              }
            }
            break;
          }
        }
      }
      return {
        unsubscribe: () => {
          this.observers.delete(observer);
        }
      };
    }
    on(type, handler) {
      let listeners = this.eventListeners.get(type);
      if (!listeners) {
        listeners = new Set;
        this.eventListeners.set(type, listeners);
      }
      const wrappedHandler = handler.bind(undefined);
      listeners.add(wrappedHandler);
      return {
        unsubscribe: () => {
          listeners.delete(wrappedHandler);
        }
      };
    }
    select(selector, equalityFn = Object.is) {
      return {
        subscribe: (observerOrFn) => {
          const observer = toObserver(observerOrFn);
          const snapshot = this.getSnapshot();
          let previousSelected = selector(snapshot);
          return this.subscribe((snapshot) => {
            const nextSelected = selector(snapshot);
            if (!equalityFn(previousSelected, nextSelected)) {
              previousSelected = nextSelected;
              observer.next?.(nextSelected);
            }
          });
        },
        get: () => selector(this.getSnapshot())
      };
    }
    start() {
      if (this._processingStatus === ProcessingStatus.Running) {
        return this;
      }
      if (this._syncSnapshot) {
        this.subscribe({
          next: (snapshot) => {
            if (snapshot.status === "active") {
              this.system._relay(this, this._parent, {
                type: `xstate.snapshot.${this.id}`,
                snapshot
              });
            }
          },
          error: () => {}
        });
      }
      this.system._register(this.sessionId, this);
      if (this.systemId) {
        this.system._set(this.systemId, this);
      }
      this._processingStatus = ProcessingStatus.Running;
      const initEvent = createInitEvent(this.options.input);
      this.system._sendInspectionEvent({
        type: "@xstate.event",
        sourceRef: this._parent,
        actorRef: this,
        event: initEvent
      });
      const status = this._snapshot.status;
      switch (status) {
        case "done":
          this.update(this._snapshot, initEvent);
          return this;
        case "error":
          this._error(this._snapshot.error);
          return this;
      }
      if (!this._parent) {
        this.system.start();
      }
      if (this.logic.start) {
        try {
          this.logic.start(this._snapshot, this._actorScope);
        } catch (err) {
          this._snapshot = {
            ...this._snapshot,
            status: "error",
            error: err
          };
          this._error(err);
          return this;
        }
      }
      this.update(this._snapshot, initEvent);
      if (this.options.devTools) {
        this.attachDevTools();
      }
      this.mailbox.start();
      return this;
    }
    _process(event) {
      let nextState;
      let caughtError;
      try {
        nextState = this.logic.transition(this._snapshot, event, this._actorScope);
      } catch (err) {
        caughtError = {
          err
        };
      }
      if (caughtError) {
        const {
          err
        } = caughtError;
        this._snapshot = {
          ...this._snapshot,
          status: "error",
          error: err
        };
        this._error(err);
        return;
      }
      this.update(nextState, event);
      if (event.type === XSTATE_STOP) {
        this._stopProcedure();
        this._complete();
      }
    }
    _stop() {
      if (this._processingStatus === ProcessingStatus.Stopped) {
        return this;
      }
      this.mailbox.clear();
      if (this._processingStatus === ProcessingStatus.NotStarted) {
        this._processingStatus = ProcessingStatus.Stopped;
        return this;
      }
      this.mailbox.enqueue({
        type: XSTATE_STOP
      });
      return this;
    }
    stop() {
      if (this._parent) {
        throw new Error("A non-root actor cannot be stopped directly.");
      }
      return this._stop();
    }
    _complete() {
      for (const observer of this.observers) {
        try {
          observer.complete?.();
        } catch (err) {
          reportUnhandledError(err);
        }
      }
      this.observers.clear();
      this.eventListeners.clear();
    }
    _reportError(err) {
      if (!this.observers.size) {
        if (!this._parent) {
          reportUnhandledError(err);
        }
        this.eventListeners.clear();
        return;
      }
      let reportError = false;
      for (const observer of this.observers) {
        const errorListener = observer.error;
        reportError ||= !errorListener;
        try {
          errorListener?.(err);
        } catch (err2) {
          reportUnhandledError(err2);
        }
      }
      this.observers.clear();
      this.eventListeners.clear();
      if (reportError) {
        reportUnhandledError(err);
      }
    }
    _error(err) {
      this._stopProcedure();
      this._reportError(err);
      if (this._parent) {
        this.system._relay(this, this._parent, createErrorActorEvent(this.id, err));
      }
    }
    _stopProcedure() {
      if (this._processingStatus !== ProcessingStatus.Running) {
        return this;
      }
      this.system.scheduler.cancelAll(this);
      this.mailbox.clear();
      this.mailbox = new Mailbox(this._process.bind(this));
      this._processingStatus = ProcessingStatus.Stopped;
      this.system._unregister(this);
      return this;
    }
    _send(event) {
      if (this._processingStatus === ProcessingStatus.Stopped) {
        {
          let eventString;
          try {
            eventString = JSON.stringify(event);
          } catch {
            eventString = String(event);
          }
          console.warn(`Event "${event.type}" was sent to stopped actor "${this.id} (${this.sessionId})". This actor has already reached its final state, and will not transition.
Event: ${eventString}`);
        }
        return;
      }
      this.mailbox.enqueue(event);
    }
    send(event) {
      if (typeof event === "string") {
        throw new Error(`Only event objects may be sent to actors; use .send({ type: "${event}" }) instead`);
      }
      this.system._relay(undefined, this, event);
    }
    attachDevTools() {
      const {
        devTools
      } = this.options;
      if (devTools) {
        const resolvedDevToolsAdapter = typeof devTools === "function" ? devTools : dist_xstateDev.devToolsAdapter;
        resolvedDevToolsAdapter(this);
      }
    }
    toJSON() {
      return {
        xstate$$type: $$ACTOR_TYPE,
        id: this.id
      };
    }
    getPersistedSnapshot(options) {
      return this.logic.getPersistedSnapshot(this._snapshot, options);
    }
    [symbolObservable]() {
      return this;
    }
    getSnapshot() {
      if (!this._snapshot) {
        throw new Error(`Snapshot can't be read while the actor initializes itself`);
      }
      return this._snapshot;
    }
  }
  function createActor(logic, ...[options]) {
    return new Actor(logic, options);
  }
  var interpret = createActor;
  function resolveCancel(_, snapshot, actionArgs, actionParams, {
    sendId
  }) {
    const resolvedSendId = typeof sendId === "function" ? sendId(actionArgs, actionParams) : sendId;
    return [snapshot, {
      sendId: resolvedSendId
    }, undefined];
  }
  function executeCancel(actorScope, params) {
    actorScope.defer(() => {
      actorScope.system.scheduler.cancel(actorScope.self, params.sendId);
    });
  }
  function cancel(sendId) {
    function cancel(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    cancel.type = "xstate.cancel";
    cancel.sendId = sendId;
    cancel.resolve = resolveCancel;
    cancel.execute = executeCancel;
    return cancel;
  }
  function resolveSpawn(actorScope, snapshot, actionArgs, _actionParams, {
    id,
    systemId,
    src,
    input,
    syncSnapshot
  }) {
    const logic = typeof src === "string" ? resolveReferencedActor(snapshot.machine, src) : src;
    const resolvedId = typeof id === "function" ? id(actionArgs) : id;
    let actorRef;
    let resolvedInput = undefined;
    if (logic) {
      resolvedInput = typeof input === "function" ? input({
        context: snapshot.context,
        event: actionArgs.event,
        self: actorScope.self
      }) : input;
      actorRef = createActor(logic, {
        id: resolvedId,
        src,
        parent: actorScope.self,
        syncSnapshot,
        systemId,
        input: resolvedInput
      });
    }
    if (!actorRef) {
      console.warn(`Actor type '${src}' not found in machine '${actorScope.id}'.`);
    }
    return [cloneMachineSnapshot(snapshot, {
      children: {
        ...snapshot.children,
        [resolvedId]: actorRef
      }
    }), {
      id,
      systemId,
      actorRef,
      src,
      input: resolvedInput
    }, undefined];
  }
  function executeSpawn(actorScope, {
    actorRef
  }) {
    if (!actorRef) {
      return;
    }
    actorScope.defer(() => {
      if (actorRef._processingStatus === ProcessingStatus.Stopped) {
        return;
      }
      actorRef.start();
    });
  }
  function spawnChild(...[src, {
    id,
    systemId,
    input,
    syncSnapshot = false
  } = {}]) {
    function spawnChild(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    spawnChild.type = "xstate.spawnChild";
    spawnChild.id = id;
    spawnChild.systemId = systemId;
    spawnChild.src = src;
    spawnChild.input = input;
    spawnChild.syncSnapshot = syncSnapshot;
    spawnChild.resolve = resolveSpawn;
    spawnChild.execute = executeSpawn;
    return spawnChild;
  }
  function resolveStop(_, snapshot, args, actionParams, {
    actorRef
  }) {
    const actorRefOrString = typeof actorRef === "function" ? actorRef(args, actionParams) : actorRef;
    const resolvedActorRef = typeof actorRefOrString === "string" ? snapshot.children[actorRefOrString] : actorRefOrString;
    let children = snapshot.children;
    if (resolvedActorRef) {
      children = {
        ...children
      };
      delete children[resolvedActorRef.id];
    }
    return [cloneMachineSnapshot(snapshot, {
      children
    }), resolvedActorRef, undefined];
  }
  function unregisterRecursively(actorScope, actorRef) {
    const snapshot = actorRef.getSnapshot();
    if (snapshot && "children" in snapshot) {
      for (const child of Object.values(snapshot.children)) {
        unregisterRecursively(actorScope, child);
      }
    }
    actorScope.system._unregister(actorRef);
  }
  function executeStop(actorScope, actorRef) {
    if (!actorRef) {
      return;
    }
    unregisterRecursively(actorScope, actorRef);
    if (actorRef._processingStatus !== ProcessingStatus.Running) {
      actorScope.stopChild(actorRef);
      return;
    }
    actorScope.defer(() => {
      actorScope.stopChild(actorRef);
    });
  }
  function stopChild(actorRef) {
    function stop(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    stop.type = "xstate.stopChild";
    stop.actorRef = actorRef;
    stop.resolve = resolveStop;
    stop.execute = executeStop;
    return stop;
  }
  var stop = stopChild;
  function checkStateIn(snapshot, _, {
    stateValue
  }) {
    if (typeof stateValue === "string" && isStateId(stateValue)) {
      const target = snapshot.machine.getStateNodeById(stateValue);
      return snapshot._nodes.some((sn) => sn === target);
    }
    return snapshot.matches(stateValue);
  }
  function stateIn(stateValue) {
    function stateIn() {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    stateIn.check = checkStateIn;
    stateIn.stateValue = stateValue;
    return stateIn;
  }
  function checkNot(snapshot, {
    context,
    event
  }, {
    guards
  }) {
    return !evaluateGuard(guards[0], context, event, snapshot);
  }
  function not(guard) {
    function not(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    not.check = checkNot;
    not.guards = [guard];
    return not;
  }
  function checkAnd(snapshot, {
    context,
    event
  }, {
    guards
  }) {
    return guards.every((guard) => evaluateGuard(guard, context, event, snapshot));
  }
  function and(guards) {
    function and(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    and.check = checkAnd;
    and.guards = guards;
    return and;
  }
  function checkOr(snapshot, {
    context,
    event
  }, {
    guards
  }) {
    return guards.some((guard) => evaluateGuard(guard, context, event, snapshot));
  }
  function or(guards) {
    function or(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    or.check = checkOr;
    or.guards = guards;
    return or;
  }
  function evaluateGuard(guard, context, event, snapshot) {
    const {
      machine
    } = snapshot;
    const isInline = typeof guard === "function";
    const resolved = isInline ? guard : machine.implementations.guards[typeof guard === "string" ? guard : guard.type];
    if (!isInline && !resolved) {
      throw new Error(`Guard '${typeof guard === "string" ? guard : guard.type}' is not implemented.'.`);
    }
    if (typeof resolved !== "function") {
      return evaluateGuard(resolved, context, event, snapshot);
    }
    const guardArgs = {
      context,
      event
    };
    const guardParams = isInline || typeof guard === "string" ? undefined : ("params" in guard) ? typeof guard.params === "function" ? guard.params({
      context,
      event
    }) : guard.params : undefined;
    if (!("check" in resolved)) {
      return resolved(guardArgs, guardParams);
    }
    const builtinGuard = resolved;
    return builtinGuard.check(snapshot, guardArgs, resolved);
  }
  function isAtomicStateNode(stateNode) {
    return stateNode.type === "atomic" || stateNode.type === "final";
  }
  function getChildren(stateNode) {
    return Object.values(stateNode.states).filter((sn) => sn.type !== "history");
  }
  function getProperAncestors(stateNode, toStateNode) {
    const ancestors = [];
    if (toStateNode === stateNode) {
      return ancestors;
    }
    let m = stateNode.parent;
    while (m && m !== toStateNode) {
      ancestors.push(m);
      m = m.parent;
    }
    return ancestors;
  }
  function getAllStateNodes(stateNodes) {
    const nodeSet = new Set(stateNodes);
    const adjList = getAdjList(nodeSet);
    for (const s of nodeSet) {
      if (s.type === "compound" && (!adjList.get(s) || !adjList.get(s).length)) {
        getInitialStateNodesWithTheirAncestors(s).forEach((sn) => nodeSet.add(sn));
      } else {
        if (s.type === "parallel") {
          for (const child of getChildren(s)) {
            if (child.type === "history") {
              continue;
            }
            if (!nodeSet.has(child)) {
              const initialStates = getInitialStateNodesWithTheirAncestors(child);
              for (const initialStateNode of initialStates) {
                nodeSet.add(initialStateNode);
              }
            }
          }
        }
      }
    }
    for (const s of nodeSet) {
      let m = s.parent;
      while (m) {
        nodeSet.add(m);
        m = m.parent;
      }
    }
    return nodeSet;
  }
  function getValueFromAdj(baseNode, adjList) {
    const childStateNodes = adjList.get(baseNode);
    if (!childStateNodes) {
      return {};
    }
    if (baseNode.type === "compound") {
      const childStateNode = childStateNodes[0];
      if (childStateNode) {
        if (isAtomicStateNode(childStateNode)) {
          return childStateNode.key;
        }
      } else {
        return {};
      }
    }
    const stateValue = {};
    for (const childStateNode of childStateNodes) {
      stateValue[childStateNode.key] = getValueFromAdj(childStateNode, adjList);
    }
    return stateValue;
  }
  function getAdjList(stateNodes) {
    const adjList = new Map;
    for (const s of stateNodes) {
      if (!adjList.has(s)) {
        adjList.set(s, []);
      }
      if (s.parent) {
        if (!adjList.has(s.parent)) {
          adjList.set(s.parent, []);
        }
        adjList.get(s.parent).push(s);
      }
    }
    return adjList;
  }
  function getStateValue(rootNode, stateNodes) {
    const config = getAllStateNodes(stateNodes);
    return getValueFromAdj(rootNode, getAdjList(config));
  }
  function isInFinalState(stateNodeSet, stateNode) {
    if (stateNode.type === "compound") {
      return getChildren(stateNode).some((s) => s.type === "final" && stateNodeSet.has(s));
    }
    if (stateNode.type === "parallel") {
      return getChildren(stateNode).every((sn) => isInFinalState(stateNodeSet, sn));
    }
    return stateNode.type === "final";
  }
  var isStateId = (str) => str[0] === STATE_IDENTIFIER;
  function getCandidates(stateNode, receivedEventType) {
    const exactMatch = stateNode.transitions.get(receivedEventType);
    const wildcardCandidates = [...stateNode.transitions.keys()].filter((eventDescriptor) => eventDescriptor !== receivedEventType && matchesEventDescriptor(receivedEventType, eventDescriptor)).sort((a, b) => b.length - a.length).flatMap((key) => stateNode.transitions.get(key));
    return exactMatch ? [...exactMatch, ...wildcardCandidates] : wildcardCandidates;
  }
  function getDelayedTransitions(stateNode) {
    const afterConfig = stateNode.config.after;
    if (!afterConfig) {
      return [];
    }
    const mutateEntryExit = (delay) => {
      const afterEvent = createAfterEvent(delay, stateNode.id);
      const eventType = afterEvent.type;
      stateNode.entry.push(raise(afterEvent, {
        id: eventType,
        delay
      }));
      stateNode.exit.push(cancel(eventType));
      return eventType;
    };
    const delayedTransitions = Object.keys(afterConfig).flatMap((delay) => {
      const configTransition = afterConfig[delay];
      const resolvedTransition = typeof configTransition === "string" ? {
        target: configTransition
      } : configTransition;
      const resolvedDelay = Number.isNaN(+delay) ? delay : +delay;
      const eventType = mutateEntryExit(resolvedDelay);
      return toArray(resolvedTransition).map((transition) => ({
        ...transition,
        event: eventType,
        delay: resolvedDelay
      }));
    });
    return delayedTransitions.map((delayedTransition) => {
      const {
        delay
      } = delayedTransition;
      return {
        ...formatTransition(stateNode, delayedTransition.event, delayedTransition),
        delay
      };
    });
  }
  function formatTransition(stateNode, descriptor, transitionConfig) {
    const normalizedTarget = normalizeTarget(transitionConfig.target);
    const reenter = transitionConfig.reenter ?? false;
    const target = resolveTarget(stateNode, normalizedTarget);
    if (transitionConfig.cond) {
      throw new Error(`State "${stateNode.id}" has declared \`cond\` for one of its transitions. This property has been renamed to \`guard\`. Please update your code.`);
    }
    const transition = {
      ...transitionConfig,
      actions: toArray(transitionConfig.actions),
      guard: transitionConfig.guard,
      target,
      source: stateNode,
      reenter,
      eventType: descriptor,
      toJSON: () => ({
        ...transition,
        source: `#${stateNode.id}`,
        target: target ? target.map((t) => `#${t.id}`) : undefined
      })
    };
    return transition;
  }
  function formatTransitions(stateNode) {
    const transitions = new Map;
    if (stateNode.config.on) {
      for (const descriptor of Object.keys(stateNode.config.on)) {
        if (descriptor === NULL_EVENT) {
          throw new Error('Null events ("") cannot be specified as a transition key. Use `always: { ... }` instead.');
        }
        const transitionsConfig = stateNode.config.on[descriptor];
        transitions.set(descriptor, toTransitionConfigArray(transitionsConfig).map((t) => formatTransition(stateNode, descriptor, t)));
      }
    }
    if (stateNode.config.onDone) {
      const descriptor = `xstate.done.state.${stateNode.id}`;
      transitions.set(descriptor, toTransitionConfigArray(stateNode.config.onDone).map((t) => formatTransition(stateNode, descriptor, t)));
    }
    for (const invokeDef of stateNode.invoke) {
      if (invokeDef.onDone) {
        const descriptor = `xstate.done.actor.${invokeDef.id}`;
        transitions.set(descriptor, toTransitionConfigArray(invokeDef.onDone).map((t) => formatTransition(stateNode, descriptor, t)));
      }
      if (invokeDef.onError) {
        const descriptor = `xstate.error.actor.${invokeDef.id}`;
        transitions.set(descriptor, toTransitionConfigArray(invokeDef.onError).map((t) => formatTransition(stateNode, descriptor, t)));
      }
      if (invokeDef.onSnapshot) {
        const descriptor = `xstate.snapshot.${invokeDef.id}`;
        transitions.set(descriptor, toTransitionConfigArray(invokeDef.onSnapshot).map((t) => formatTransition(stateNode, descriptor, t)));
      }
    }
    for (const delayedTransition of stateNode.after) {
      let existing = transitions.get(delayedTransition.eventType);
      if (!existing) {
        existing = [];
        transitions.set(delayedTransition.eventType, existing);
      }
      existing.push(delayedTransition);
    }
    return transitions;
  }
  function formatRouteTransitions(rootStateNode) {
    const routeTransitions = [];
    const collectRoutes = (states) => {
      Object.values(states).forEach((sn) => {
        if (sn.config.route && sn.config.id) {
          const routeId = sn.config.id;
          const userGuard = sn.config.route.guard;
          const routeMatches = ({
            event
          }) => event.to === `#${routeId}`;
          const transition = {
            ...sn.config.route,
            guard: userGuard ? and([routeMatches, userGuard]) : routeMatches,
            target: `#${routeId}`
          };
          routeTransitions.push(formatTransition(rootStateNode, "xstate.route", transition));
        }
        if (sn.states) {
          collectRoutes(sn.states);
        }
      });
    };
    collectRoutes(rootStateNode.states);
    if (routeTransitions.length > 0) {
      rootStateNode.transitions.set("xstate.route", routeTransitions);
    }
  }
  function formatInitialTransition(stateNode, _target) {
    const resolvedTarget = typeof _target === "string" ? stateNode.states[_target] : _target ? stateNode.states[_target.target] : undefined;
    if (!resolvedTarget && _target) {
      throw new Error(`Initial state node "${_target}" not found on parent state node #${stateNode.id}`);
    }
    const transition = {
      source: stateNode,
      actions: !_target || typeof _target === "string" ? [] : toArray(_target.actions),
      eventType: null,
      reenter: false,
      target: resolvedTarget ? [resolvedTarget] : [],
      meta: typeof _target === "object" ? _target.meta : undefined,
      description: typeof _target === "object" ? _target.description : undefined,
      toJSON: () => ({
        ...transition,
        source: `#${stateNode.id}`,
        target: resolvedTarget ? [`#${resolvedTarget.id}`] : []
      })
    };
    return transition;
  }
  function resolveTarget(stateNode, targets) {
    if (targets === undefined) {
      return;
    }
    return targets.map((target) => {
      if (typeof target !== "string") {
        return target;
      }
      if (isStateId(target)) {
        return stateNode.machine.getStateNodeById(target);
      }
      const isInternalTarget = target[0] === STATE_DELIMITER;
      if (isInternalTarget && !stateNode.parent) {
        return getStateNodeByPath(stateNode, target.slice(1));
      }
      const resolvedTarget = isInternalTarget ? stateNode.key + target : target;
      if (stateNode.parent) {
        try {
          const targetStateNode = getStateNodeByPath(stateNode.parent, resolvedTarget);
          return targetStateNode;
        } catch (err) {
          throw new Error(`Invalid transition definition for state node '${stateNode.id}':
${err.message}`);
        }
      } else {
        throw new Error(`Invalid target: "${target}" is not a valid target from the root node. Did you mean ".${target}"?`);
      }
    });
  }
  function resolveHistoryDefaultTransition(stateNode) {
    const normalizedTarget = normalizeTarget(stateNode.config.target);
    if (!normalizedTarget) {
      if (stateNode.parent.type === "parallel") {
        return {
          target: [stateNode.parent]
        };
      }
      return stateNode.parent.initial;
    }
    return {
      target: normalizedTarget.map((t) => typeof t === "string" ? getStateNodeByPath(stateNode.parent, t) : t)
    };
  }
  function isHistoryNode(stateNode) {
    return stateNode.type === "history";
  }
  function getInitialStateNodesWithTheirAncestors(stateNode) {
    const states = getInitialStateNodes(stateNode);
    for (const initialState of states) {
      for (const ancestor of getProperAncestors(initialState, stateNode)) {
        states.add(ancestor);
      }
    }
    return states;
  }
  function getInitialStateNodes(stateNode) {
    const set = new Set;
    function iter(descStateNode) {
      if (set.has(descStateNode)) {
        return;
      }
      set.add(descStateNode);
      if (descStateNode.type === "compound") {
        iter(descStateNode.initial.target[0]);
      } else if (descStateNode.type === "parallel") {
        for (const child of getChildren(descStateNode)) {
          iter(child);
        }
      }
    }
    iter(stateNode);
    return set;
  }
  function getStateNode(stateNode, stateKey) {
    if (isStateId(stateKey)) {
      return stateNode.machine.getStateNodeById(stateKey);
    }
    if (!stateNode.states) {
      throw new Error(`Unable to retrieve child state '${stateKey}' from '${stateNode.id}'; no child states exist.`);
    }
    const result = stateNode.states[stateKey];
    if (!result) {
      throw new Error(`Child state '${stateKey}' does not exist on '${stateNode.id}'`);
    }
    return result;
  }
  function getStateNodeByPath(stateNode, statePath) {
    if (typeof statePath === "string" && isStateId(statePath)) {
      try {
        return stateNode.machine.getStateNodeById(statePath);
      } catch {}
    }
    const arrayStatePath = toStatePath(statePath).slice();
    let currentStateNode = stateNode;
    while (arrayStatePath.length) {
      const key = arrayStatePath.shift();
      if (!key.length) {
        break;
      }
      currentStateNode = getStateNode(currentStateNode, key);
    }
    return currentStateNode;
  }
  function getStateNodes(stateNode, stateValue) {
    if (typeof stateValue === "string") {
      const childStateNode = stateNode.states[stateValue];
      if (!childStateNode) {
        throw new Error(`State '${stateValue}' does not exist on '${stateNode.id}'`);
      }
      return [stateNode, childStateNode];
    }
    const childStateKeys = Object.keys(stateValue);
    const childStateNodes = childStateKeys.map((subStateKey) => getStateNode(stateNode, subStateKey)).filter(Boolean);
    return [stateNode.machine.root, stateNode].concat(childStateNodes, childStateKeys.reduce((allSubStateNodes, subStateKey) => {
      const subStateNode = getStateNode(stateNode, subStateKey);
      if (!subStateNode) {
        return allSubStateNodes;
      }
      const subStateNodes = getStateNodes(subStateNode, stateValue[subStateKey]);
      return allSubStateNodes.concat(subStateNodes);
    }, []));
  }
  function transitionAtomicNode(stateNode, stateValue, snapshot, event) {
    const childStateNode = getStateNode(stateNode, stateValue);
    const next = childStateNode.next(snapshot, event);
    if (!next || !next.length) {
      return stateNode.next(snapshot, event);
    }
    return next;
  }
  function transitionCompoundNode(stateNode, stateValue, snapshot, event) {
    const subStateKeys = Object.keys(stateValue);
    const childStateNode = getStateNode(stateNode, subStateKeys[0]);
    const next = transitionNode(childStateNode, stateValue[subStateKeys[0]], snapshot, event);
    if (!next || !next.length) {
      return stateNode.next(snapshot, event);
    }
    return next;
  }
  function transitionParallelNode(stateNode, stateValue, snapshot, event) {
    const allInnerTransitions = [];
    for (const subStateKey of Object.keys(stateValue)) {
      const subStateValue = stateValue[subStateKey];
      if (!subStateValue) {
        continue;
      }
      const subStateNode = getStateNode(stateNode, subStateKey);
      const innerTransitions = transitionNode(subStateNode, subStateValue, snapshot, event);
      if (innerTransitions) {
        allInnerTransitions.push(...innerTransitions);
      }
    }
    if (!allInnerTransitions.length) {
      return stateNode.next(snapshot, event);
    }
    return allInnerTransitions;
  }
  function transitionNode(stateNode, stateValue, snapshot, event) {
    if (typeof stateValue === "string") {
      return transitionAtomicNode(stateNode, stateValue, snapshot, event);
    }
    if (Object.keys(stateValue).length === 1) {
      return transitionCompoundNode(stateNode, stateValue, snapshot, event);
    }
    return transitionParallelNode(stateNode, stateValue, snapshot, event);
  }
  function getHistoryNodes(stateNode) {
    return Object.keys(stateNode.states).map((key) => stateNode.states[key]).filter((sn) => sn.type === "history");
  }
  function isDescendant(childStateNode, parentStateNode) {
    let marker = childStateNode;
    while (marker.parent && marker.parent !== parentStateNode) {
      marker = marker.parent;
    }
    return marker.parent === parentStateNode;
  }
  function hasIntersection(s1, s2) {
    const set1 = new Set(s1);
    const set2 = new Set(s2);
    for (const item of set1) {
      if (set2.has(item)) {
        return true;
      }
    }
    for (const item of set2) {
      if (set1.has(item)) {
        return true;
      }
    }
    return false;
  }
  function removeConflictingTransitions(enabledTransitions, stateNodeSet, historyValue) {
    const filteredTransitions = new Set;
    for (const t1 of enabledTransitions) {
      let t1Preempted = false;
      const transitionsToRemove = new Set;
      for (const t2 of filteredTransitions) {
        if (hasIntersection(computeExitSet([t1], stateNodeSet, historyValue), computeExitSet([t2], stateNodeSet, historyValue))) {
          if (isDescendant(t1.source, t2.source)) {
            transitionsToRemove.add(t2);
          } else {
            t1Preempted = true;
            break;
          }
        }
      }
      if (!t1Preempted) {
        for (const t3 of transitionsToRemove) {
          filteredTransitions.delete(t3);
        }
        filteredTransitions.add(t1);
      }
    }
    return Array.from(filteredTransitions);
  }
  function findLeastCommonAncestor(stateNodes) {
    const [head, ...tail] = stateNodes;
    for (const ancestor of getProperAncestors(head, undefined)) {
      if (tail.every((sn) => isDescendant(sn, ancestor))) {
        return ancestor;
      }
    }
  }
  function getEffectiveTargetStates(transition, historyValue) {
    if (!transition.target) {
      return [];
    }
    const targets = new Set;
    for (const targetNode of transition.target) {
      if (isHistoryNode(targetNode)) {
        if (historyValue[targetNode.id]) {
          for (const node of historyValue[targetNode.id]) {
            targets.add(node);
          }
        } else {
          for (const node of getEffectiveTargetStates(resolveHistoryDefaultTransition(targetNode), historyValue)) {
            targets.add(node);
          }
        }
      } else {
        targets.add(targetNode);
      }
    }
    return [...targets];
  }
  function getTransitionDomain(transition, historyValue) {
    const targetStates = getEffectiveTargetStates(transition, historyValue);
    if (!targetStates) {
      return;
    }
    if (!transition.reenter && targetStates.every((target) => target === transition.source || isDescendant(target, transition.source))) {
      return transition.source;
    }
    const lca = findLeastCommonAncestor(targetStates.concat(transition.source));
    if (lca) {
      return lca;
    }
    if (transition.reenter) {
      return;
    }
    return transition.source.machine.root;
  }
  function computeExitSet(transitions, stateNodeSet, historyValue) {
    const statesToExit = new Set;
    for (const t of transitions) {
      if (t.target?.length) {
        const domain = getTransitionDomain(t, historyValue);
        if (t.reenter && t.source === domain) {
          statesToExit.add(domain);
        }
        for (const stateNode of stateNodeSet) {
          if (isDescendant(stateNode, domain)) {
            statesToExit.add(stateNode);
          }
        }
      }
    }
    return [...statesToExit];
  }
  function areStateNodeCollectionsEqual(prevStateNodes, nextStateNodeSet) {
    if (prevStateNodes.length !== nextStateNodeSet.size) {
      return false;
    }
    for (const node of prevStateNodes) {
      if (!nextStateNodeSet.has(node)) {
        return false;
      }
    }
    return true;
  }
  function initialMicrostep(root, preInitialState, actorScope, initEvent, internalQueue) {
    return microstep([{
      target: [...getInitialStateNodes(root)],
      source: root,
      reenter: true,
      actions: [],
      eventType: null,
      toJSON: null
    }], preInitialState, actorScope, initEvent, true, internalQueue);
  }
  function microstep(transitions, currentSnapshot, actorScope, event, isInitial, internalQueue) {
    const actions = [];
    if (!transitions.length) {
      return [currentSnapshot, actions];
    }
    const originalExecutor = actorScope.actionExecutor;
    actorScope.actionExecutor = (action) => {
      actions.push(action);
      originalExecutor(action);
    };
    try {
      const mutStateNodeSet = new Set(currentSnapshot._nodes);
      let historyValue = currentSnapshot.historyValue;
      const filteredTransitions = removeConflictingTransitions(transitions, mutStateNodeSet, historyValue);
      let nextState = currentSnapshot;
      if (!isInitial) {
        [nextState, historyValue] = exitStates(nextState, event, actorScope, filteredTransitions, mutStateNodeSet, historyValue, internalQueue, actorScope.actionExecutor);
      }
      nextState = resolveActionsAndContext(nextState, event, actorScope, filteredTransitions.flatMap((t) => t.actions), internalQueue, undefined);
      nextState = enterStates(nextState, event, actorScope, filteredTransitions, mutStateNodeSet, internalQueue, historyValue, isInitial);
      const nextStateNodes = [...mutStateNodeSet];
      if (nextState.status === "done") {
        nextState = resolveActionsAndContext(nextState, event, actorScope, nextStateNodes.sort((a, b) => b.order - a.order).flatMap((state) => state.exit), internalQueue, undefined);
      }
      try {
        if (historyValue === currentSnapshot.historyValue && areStateNodeCollectionsEqual(currentSnapshot._nodes, mutStateNodeSet)) {
          return [nextState, actions];
        }
        return [cloneMachineSnapshot(nextState, {
          _nodes: nextStateNodes,
          historyValue
        }), actions];
      } catch (e) {
        throw e;
      }
    } finally {
      actorScope.actionExecutor = originalExecutor;
    }
  }
  function getMachineOutput(snapshot, event, actorScope, rootNode, rootCompletionNode) {
    if (rootNode.output === undefined) {
      return;
    }
    const doneStateEvent = createDoneStateEvent(rootCompletionNode.id, rootCompletionNode.output !== undefined && rootCompletionNode.parent ? resolveOutput(rootCompletionNode.output, snapshot.context, event, actorScope.self) : undefined);
    return resolveOutput(rootNode.output, snapshot.context, doneStateEvent, actorScope.self);
  }
  function enterStates(currentSnapshot, event, actorScope, filteredTransitions, mutStateNodeSet, internalQueue, historyValue, isInitial) {
    let nextSnapshot = currentSnapshot;
    const statesToEnter = new Set;
    const statesForDefaultEntry = new Set;
    computeEntrySet(filteredTransitions, historyValue, statesForDefaultEntry, statesToEnter);
    if (isInitial) {
      statesForDefaultEntry.add(currentSnapshot.machine.root);
    }
    const completedNodes = new Set;
    for (const stateNodeToEnter of [...statesToEnter].sort((a, b) => a.order - b.order)) {
      mutStateNodeSet.add(stateNodeToEnter);
      const actions = [];
      actions.push(...stateNodeToEnter.entry);
      for (const invokeDef of stateNodeToEnter.invoke) {
        actions.push(spawnChild(invokeDef.src, {
          ...invokeDef,
          syncSnapshot: !!invokeDef.onSnapshot
        }));
      }
      if (statesForDefaultEntry.has(stateNodeToEnter)) {
        const initialActions = stateNodeToEnter.initial.actions;
        actions.push(...initialActions);
      }
      nextSnapshot = resolveActionsAndContext(nextSnapshot, event, actorScope, actions, internalQueue, stateNodeToEnter.invoke.map((invokeDef) => invokeDef.id));
      if (stateNodeToEnter.type === "final") {
        const parent = stateNodeToEnter.parent;
        let ancestorMarker = parent?.type === "parallel" ? parent : parent?.parent;
        let rootCompletionNode = ancestorMarker || stateNodeToEnter;
        if (parent?.type === "compound") {
          internalQueue.push(createDoneStateEvent(parent.id, stateNodeToEnter.output !== undefined ? resolveOutput(stateNodeToEnter.output, nextSnapshot.context, event, actorScope.self) : undefined));
        }
        while (ancestorMarker?.type === "parallel" && !completedNodes.has(ancestorMarker) && isInFinalState(mutStateNodeSet, ancestorMarker)) {
          completedNodes.add(ancestorMarker);
          internalQueue.push(createDoneStateEvent(ancestorMarker.id));
          rootCompletionNode = ancestorMarker;
          ancestorMarker = ancestorMarker.parent;
        }
        if (ancestorMarker) {
          continue;
        }
        nextSnapshot = cloneMachineSnapshot(nextSnapshot, {
          status: "done",
          output: getMachineOutput(nextSnapshot, event, actorScope, nextSnapshot.machine.root, rootCompletionNode)
        });
      }
    }
    return nextSnapshot;
  }
  function computeEntrySet(transitions, historyValue, statesForDefaultEntry, statesToEnter) {
    for (const t of transitions) {
      const domain = getTransitionDomain(t, historyValue);
      for (const s of t.target || []) {
        if (!isHistoryNode(s) && (t.source !== s || t.source !== domain || t.reenter)) {
          statesToEnter.add(s);
          statesForDefaultEntry.add(s);
        }
        addDescendantStatesToEnter(s, historyValue, statesForDefaultEntry, statesToEnter);
      }
      const targetStates = getEffectiveTargetStates(t, historyValue);
      for (const s of targetStates) {
        const ancestors = getProperAncestors(s, domain);
        if (domain?.type === "parallel") {
          ancestors.push(domain);
        }
        addAncestorStatesToEnter(statesToEnter, historyValue, statesForDefaultEntry, ancestors, !t.source.parent && t.reenter ? undefined : domain);
      }
    }
  }
  function addDescendantStatesToEnter(stateNode, historyValue, statesForDefaultEntry, statesToEnter) {
    if (isHistoryNode(stateNode)) {
      if (historyValue[stateNode.id]) {
        const historyStateNodes = historyValue[stateNode.id];
        for (const s of historyStateNodes) {
          statesToEnter.add(s);
          addDescendantStatesToEnter(s, historyValue, statesForDefaultEntry, statesToEnter);
        }
        for (const s of historyStateNodes) {
          addProperAncestorStatesToEnter(s, stateNode.parent, statesToEnter, historyValue, statesForDefaultEntry);
        }
      } else {
        const historyDefaultTransition = resolveHistoryDefaultTransition(stateNode);
        for (const s of historyDefaultTransition.target) {
          statesToEnter.add(s);
          if (historyDefaultTransition === stateNode.parent?.initial) {
            statesForDefaultEntry.add(stateNode.parent);
          }
          addDescendantStatesToEnter(s, historyValue, statesForDefaultEntry, statesToEnter);
        }
        for (const s of historyDefaultTransition.target) {
          addProperAncestorStatesToEnter(s, stateNode.parent, statesToEnter, historyValue, statesForDefaultEntry);
        }
      }
    } else {
      if (stateNode.type === "compound") {
        const [initialState] = stateNode.initial.target;
        if (!isHistoryNode(initialState)) {
          statesToEnter.add(initialState);
          statesForDefaultEntry.add(initialState);
        }
        addDescendantStatesToEnter(initialState, historyValue, statesForDefaultEntry, statesToEnter);
        addProperAncestorStatesToEnter(initialState, stateNode, statesToEnter, historyValue, statesForDefaultEntry);
      } else {
        if (stateNode.type === "parallel") {
          for (const child of getChildren(stateNode).filter((sn) => !isHistoryNode(sn))) {
            if (![...statesToEnter].some((s) => isDescendant(s, child))) {
              if (!isHistoryNode(child)) {
                statesToEnter.add(child);
                statesForDefaultEntry.add(child);
              }
              addDescendantStatesToEnter(child, historyValue, statesForDefaultEntry, statesToEnter);
            }
          }
        }
      }
    }
  }
  function addAncestorStatesToEnter(statesToEnter, historyValue, statesForDefaultEntry, ancestors, reentrancyDomain) {
    for (const anc of ancestors) {
      if (!reentrancyDomain || isDescendant(anc, reentrancyDomain)) {
        statesToEnter.add(anc);
      }
      if (anc.type === "parallel") {
        for (const child of getChildren(anc).filter((sn) => !isHistoryNode(sn))) {
          if (![...statesToEnter].some((s) => isDescendant(s, child))) {
            statesToEnter.add(child);
            addDescendantStatesToEnter(child, historyValue, statesForDefaultEntry, statesToEnter);
          }
        }
      }
    }
  }
  function addProperAncestorStatesToEnter(stateNode, toStateNode, statesToEnter, historyValue, statesForDefaultEntry) {
    addAncestorStatesToEnter(statesToEnter, historyValue, statesForDefaultEntry, getProperAncestors(stateNode, toStateNode));
  }
  function exitStates(currentSnapshot, event, actorScope, transitions, mutStateNodeSet, historyValue, internalQueue, _actionExecutor) {
    let nextSnapshot = currentSnapshot;
    const statesToExit = computeExitSet(transitions, mutStateNodeSet, historyValue);
    statesToExit.sort((a, b) => b.order - a.order);
    let changedHistory;
    for (const exitStateNode of statesToExit) {
      for (const historyNode of getHistoryNodes(exitStateNode)) {
        let predicate;
        if (historyNode.history === "deep") {
          predicate = (sn) => isAtomicStateNode(sn) && isDescendant(sn, exitStateNode);
        } else {
          predicate = (sn) => {
            return sn.parent === exitStateNode;
          };
        }
        changedHistory ??= {
          ...historyValue
        };
        changedHistory[historyNode.id] = Array.from(mutStateNodeSet).filter(predicate);
      }
    }
    for (const s of statesToExit) {
      nextSnapshot = resolveActionsAndContext(nextSnapshot, event, actorScope, [...s.exit, ...s.invoke.map((def) => stopChild(def.id))], internalQueue, undefined);
      mutStateNodeSet.delete(s);
    }
    return [nextSnapshot, changedHistory || historyValue];
  }
  function getAction(machine, actionType) {
    return machine.implementations.actions[actionType];
  }
  function resolveAndExecuteActionsWithContext(currentSnapshot, event, actorScope, actions, extra, retries) {
    const {
      machine
    } = currentSnapshot;
    let intermediateSnapshot = currentSnapshot;
    for (const action of actions) {
      const isInline = typeof action === "function";
      const resolvedAction = isInline ? action : getAction(machine, typeof action === "string" ? action : action.type);
      const actionArgs = {
        context: intermediateSnapshot.context,
        event,
        self: actorScope.self,
        system: actorScope.system
      };
      const actionParams = isInline || typeof action === "string" ? undefined : ("params" in action) ? typeof action.params === "function" ? action.params({
        context: intermediateSnapshot.context,
        event
      }) : action.params : undefined;
      if (!resolvedAction || !("resolve" in resolvedAction)) {
        actorScope.actionExecutor({
          type: typeof action === "string" ? action : typeof action === "object" ? action.type : action.name || "(anonymous)",
          info: actionArgs,
          params: actionParams,
          exec: resolvedAction
        });
        continue;
      }
      const builtinAction = resolvedAction;
      const [nextState, params, actions] = builtinAction.resolve(actorScope, intermediateSnapshot, actionArgs, actionParams, resolvedAction, extra);
      intermediateSnapshot = nextState;
      if ("retryResolve" in builtinAction) {
        retries?.push([builtinAction, params]);
      }
      if ("execute" in builtinAction) {
        actorScope.actionExecutor({
          type: builtinAction.type,
          info: actionArgs,
          params,
          exec: builtinAction.execute.bind(null, actorScope, params)
        });
      }
      if (actions) {
        intermediateSnapshot = resolveAndExecuteActionsWithContext(intermediateSnapshot, event, actorScope, actions, extra, retries);
      }
    }
    return intermediateSnapshot;
  }
  function resolveActionsAndContext(currentSnapshot, event, actorScope, actions, internalQueue, deferredActorIds) {
    const retries = deferredActorIds ? [] : undefined;
    const nextState = resolveAndExecuteActionsWithContext(currentSnapshot, event, actorScope, actions, {
      internalQueue,
      deferredActorIds
    }, retries);
    retries?.forEach(([builtinAction, params]) => {
      builtinAction.retryResolve(actorScope, nextState, params);
    });
    return nextState;
  }
  function macrostep(snapshot, event, actorScope, internalQueue) {
    if (event.type === WILDCARD) {
      throw new Error(`An event cannot have the wildcard type ('${WILDCARD}')`);
    }
    let nextSnapshot = snapshot;
    const microsteps = [];
    function addMicrostep(step, event, transitions) {
      actorScope.system._sendInspectionEvent({
        type: "@xstate.microstep",
        actorRef: actorScope.self,
        event,
        snapshot: step[0],
        _transitions: transitions
      });
      microsteps.push(step);
    }
    if (event.type === XSTATE_STOP) {
      nextSnapshot = cloneMachineSnapshot(stopChildren(nextSnapshot, event, actorScope), {
        status: "stopped"
      });
      addMicrostep([nextSnapshot, []], event, []);
      return {
        snapshot: nextSnapshot,
        microsteps
      };
    }
    let nextEvent = event;
    if (nextEvent.type !== XSTATE_INIT) {
      const currentEvent = nextEvent;
      const isErr = isErrorActorEvent(currentEvent);
      const transitions = selectTransitions(currentEvent, nextSnapshot);
      if (isErr && !transitions.length) {
        nextSnapshot = cloneMachineSnapshot(stopChildren(nextSnapshot, currentEvent, actorScope), {
          status: "error",
          error: currentEvent.error
        });
        addMicrostep([nextSnapshot, []], currentEvent, []);
        return {
          snapshot: nextSnapshot,
          microsteps
        };
      }
      const step = microstep(transitions, snapshot, actorScope, nextEvent, false, internalQueue);
      nextSnapshot = step[0];
      addMicrostep(step, currentEvent, transitions);
    }
    let shouldSelectEventlessTransitions = true;
    const maxIterations = snapshot.machine.options?.maxIterations ?? Infinity;
    let iterationCount = 0;
    while (nextSnapshot.status === "active") {
      iterationCount++;
      if (iterationCount > maxIterations) {
        throw new Error(`Infinite loop detected: the machine has processed more than ${maxIterations} microsteps without reaching a stable state. This usually happens when there's a cycle of transitions (e.g., eventless transitions or raised events causing state A -> B -> C -> A).`);
      }
      let enabledTransitions = shouldSelectEventlessTransitions ? selectEventlessTransitions(nextSnapshot, nextEvent) : [];
      const previousState = enabledTransitions.length ? nextSnapshot : undefined;
      if (!enabledTransitions.length) {
        if (!internalQueue.length) {
          break;
        }
        nextEvent = internalQueue.shift();
        enabledTransitions = selectTransitions(nextEvent, nextSnapshot);
      }
      const step = microstep(enabledTransitions, nextSnapshot, actorScope, nextEvent, false, internalQueue);
      nextSnapshot = step[0];
      shouldSelectEventlessTransitions = nextSnapshot !== previousState;
      addMicrostep(step, nextEvent, enabledTransitions);
    }
    if (nextSnapshot.status !== "active") {
      stopChildren(nextSnapshot, nextEvent, actorScope);
    }
    return {
      snapshot: nextSnapshot,
      microsteps
    };
  }
  function stopChildren(nextState, event, actorScope) {
    return resolveActionsAndContext(nextState, event, actorScope, Object.values(nextState.children).map((child) => stopChild(child)), [], undefined);
  }
  function selectTransitions(event, nextState) {
    return nextState.machine.getTransitionData(nextState, event);
  }
  function selectEventlessTransitions(nextState, event) {
    const enabledTransitionSet = new Set;
    const atomicStates = nextState._nodes.filter(isAtomicStateNode);
    for (const stateNode of atomicStates) {
      loop:
        for (const s of [stateNode].concat(getProperAncestors(stateNode, undefined))) {
          if (!s.always) {
            continue;
          }
          for (const transition of s.always) {
            if (transition.guard === undefined || evaluateGuard(transition.guard, nextState.context, event, nextState)) {
              enabledTransitionSet.add(transition);
              break loop;
            }
          }
        }
    }
    return removeConflictingTransitions(Array.from(enabledTransitionSet), new Set(nextState._nodes), nextState.historyValue);
  }
  function resolveStateValue(rootNode, stateValue) {
    const allStateNodes = getAllStateNodes(getStateNodes(rootNode, stateValue));
    return getStateValue(rootNode, [...allStateNodes]);
  }
  function isMachineSnapshot(value) {
    return !!value && typeof value === "object" && "machine" in value && "value" in value;
  }
  var machineSnapshotMatches = function matches(testValue) {
    return matchesState(testValue, this.value);
  };
  var machineSnapshotHasTag = function hasTag(tag) {
    return this.tags.has(tag);
  };
  var machineSnapshotCan = function can(event) {
    if (!this.machine) {
      console.warn(`state.can(...) used outside of a machine-created State object; this will always return false.`);
    }
    const transitionData = this.machine.getTransitionData(this, event);
    return !!transitionData?.length && transitionData.some((t) => t.target !== undefined || t.actions.length);
  };
  var machineSnapshotToJSON = function toJSON() {
    const {
      _nodes: nodes,
      tags,
      machine,
      getMeta,
      toJSON,
      can,
      hasTag,
      matches,
      ...jsonValues
    } = this;
    return {
      ...jsonValues,
      tags: Array.from(tags)
    };
  };
  var machineSnapshotGetMeta = function getMeta() {
    return this._nodes.reduce((acc, stateNode) => {
      if (stateNode.meta !== undefined) {
        acc[stateNode.id] = stateNode.meta;
      }
      return acc;
    }, {});
  };
  function createMachineSnapshot(config, machine) {
    return {
      status: config.status,
      output: config.output,
      error: config.error,
      machine,
      context: config.context,
      _nodes: config._nodes,
      value: getStateValue(machine.root, config._nodes),
      tags: new Set(config._nodes.flatMap((sn) => sn.tags)),
      children: config.children,
      historyValue: config.historyValue || {},
      matches: machineSnapshotMatches,
      hasTag: machineSnapshotHasTag,
      can: machineSnapshotCan,
      getMeta: machineSnapshotGetMeta,
      toJSON: machineSnapshotToJSON
    };
  }
  function cloneMachineSnapshot(snapshot, config = {}) {
    return createMachineSnapshot({
      ...snapshot,
      ...config
    }, snapshot.machine);
  }
  function serializeHistoryValue(historyValue) {
    if (typeof historyValue !== "object" || historyValue === null) {
      return {};
    }
    const result = {};
    for (const key in historyValue) {
      const value = historyValue[key];
      if (Array.isArray(value)) {
        result[key] = value.map((item) => ({
          id: item.id
        }));
      }
    }
    return result;
  }
  function getPersistedSnapshot(snapshot, options) {
    const {
      _nodes: nodes,
      tags,
      machine,
      children,
      context,
      can,
      hasTag,
      matches,
      getMeta,
      toJSON,
      ...jsonValues
    } = snapshot;
    const childrenJson = {};
    for (const id in children) {
      const child = children[id];
      if (typeof child.src !== "string" && (!options || !("__unsafeAllowInlineActors" in options))) {
        throw new Error("An inline child actor cannot be persisted.");
      }
      childrenJson[id] = {
        snapshot: child.getPersistedSnapshot(options),
        src: child.src,
        systemId: child.systemId,
        syncSnapshot: child._syncSnapshot
      };
    }
    const persisted = {
      ...jsonValues,
      context: persistContext(context),
      children: childrenJson,
      historyValue: serializeHistoryValue(jsonValues.historyValue)
    };
    return persisted;
  }
  function persistContext(contextPart) {
    let copy;
    for (const key in contextPart) {
      const value = contextPart[key];
      if (value && typeof value === "object") {
        if ("sessionId" in value && "send" in value && "ref" in value) {
          copy ??= Array.isArray(contextPart) ? contextPart.slice() : {
            ...contextPart
          };
          copy[key] = {
            xstate$$type: $$ACTOR_TYPE,
            id: value.id
          };
        } else {
          const result = persistContext(value);
          if (result !== value) {
            copy ??= Array.isArray(contextPart) ? contextPart.slice() : {
              ...contextPart
            };
            copy[key] = result;
          }
        }
      }
    }
    return copy ?? contextPart;
  }
  function resolveRaise(_, snapshot, args, actionParams, {
    event: eventOrExpr,
    id,
    delay
  }, {
    internalQueue
  }) {
    const delaysMap = snapshot.machine.implementations.delays;
    if (typeof eventOrExpr === "string") {
      throw new Error(`Only event objects may be used with raise; use raise({ type: "${eventOrExpr}" }) instead`);
    }
    const resolvedEvent = typeof eventOrExpr === "function" ? eventOrExpr(args, actionParams) : eventOrExpr;
    let resolvedDelay;
    if (typeof delay === "string") {
      const configDelay = delaysMap && delaysMap[delay];
      resolvedDelay = typeof configDelay === "function" ? configDelay(args, actionParams) : configDelay;
    } else {
      resolvedDelay = typeof delay === "function" ? delay(args, actionParams) : delay;
    }
    if (typeof resolvedDelay !== "number") {
      internalQueue.push(resolvedEvent);
    }
    return [snapshot, {
      event: resolvedEvent,
      id,
      delay: resolvedDelay
    }, undefined];
  }
  function executeRaise(actorScope, params) {
    const {
      event,
      delay,
      id
    } = params;
    if (typeof delay === "number") {
      actorScope.defer(() => {
        const self2 = actorScope.self;
        actorScope.system.scheduler.schedule(self2, self2, event, delay, id);
      });
      return;
    }
  }
  function raise(eventOrExpr, options) {
    if (exports.executingCustomAction) {
      console.warn("Custom actions should not call `raise()` directly, as it is not imperative. See https://stately.ai/docs/actions#built-in-actions for more details.");
    }
    function raise(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    raise.type = "xstate.raise";
    raise.event = eventOrExpr;
    raise.id = options?.id;
    raise.delay = options?.delay;
    raise.resolve = resolveRaise;
    raise.execute = executeRaise;
    return raise;
  }
  exports.$$ACTOR_TYPE = $$ACTOR_TYPE;
  exports.Actor = Actor;
  exports.NULL_EVENT = NULL_EVENT;
  exports.ProcessingStatus = ProcessingStatus;
  exports.STATE_DELIMITER = STATE_DELIMITER;
  exports.XSTATE_ERROR = XSTATE_ERROR;
  exports.XSTATE_STOP = XSTATE_STOP;
  exports.and = and;
  exports.cancel = cancel;
  exports.cloneMachineSnapshot = cloneMachineSnapshot;
  exports.createActor = createActor;
  exports.createErrorActorEvent = createErrorActorEvent;
  exports.createInitEvent = createInitEvent;
  exports.createInvokeId = createInvokeId;
  exports.createMachineSnapshot = createMachineSnapshot;
  exports.createSystem = createSystem;
  exports.evaluateGuard = evaluateGuard;
  exports.formatInitialTransition = formatInitialTransition;
  exports.formatRouteTransitions = formatRouteTransitions;
  exports.formatTransition = formatTransition;
  exports.formatTransitions = formatTransitions;
  exports.getAllOwnEventDescriptors = getAllOwnEventDescriptors;
  exports.getAllStateNodes = getAllStateNodes;
  exports.getCandidates = getCandidates;
  exports.getDelayedTransitions = getDelayedTransitions;
  exports.getPersistedSnapshot = getPersistedSnapshot;
  exports.getProperAncestors = getProperAncestors;
  exports.getStateNodeByPath = getStateNodeByPath;
  exports.getStateNodes = getStateNodes;
  exports.initialMicrostep = initialMicrostep;
  exports.interpret = interpret;
  exports.isAtomicStateNode = isAtomicStateNode;
  exports.isInFinalState = isInFinalState;
  exports.isMachineSnapshot = isMachineSnapshot;
  exports.isStateId = isStateId;
  exports.macrostep = macrostep;
  exports.mapValues = mapValues;
  exports.matchesEventDescriptor = matchesEventDescriptor;
  exports.matchesState = matchesState;
  exports.not = not;
  exports.or = or;
  exports.pathToStateValue = pathToStateValue;
  exports.raise = raise;
  exports.resolveActionsAndContext = resolveActionsAndContext;
  exports.resolveReferencedActor = resolveReferencedActor;
  exports.resolveStateValue = resolveStateValue;
  exports.spawnChild = spawnChild;
  exports.stateIn = stateIn;
  exports.stop = stop;
  exports.stopChild = stopChild;
  exports.toArray = toArray;
  exports.toObserver = toObserver;
  exports.toStatePath = toStatePath;
  exports.toTransitionConfigArray = toTransitionConfigArray;
  exports.transitionNode = transitionNode;
});

// node_modules/xstate/dist/xstate-actors.development.cjs.js
var require_xstate_actors_development_cjs = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dist_xstateGuards = require_raise_3e76cf12_development_cjs();
  require_xstate_dev_development_cjs();
  function fromTransition(transition, initialContext) {
    return {
      config: transition,
      transition: (snapshot, event, actorScope) => {
        return {
          ...snapshot,
          context: transition(snapshot.context, event, actorScope)
        };
      },
      getInitialSnapshot: (_, input) => {
        return {
          status: "active",
          output: undefined,
          error: undefined,
          context: typeof initialContext === "function" ? initialContext({
            input
          }) : initialContext
        };
      },
      getPersistedSnapshot: (snapshot) => snapshot,
      restoreSnapshot: (snapshot) => snapshot
    };
  }
  var instanceStates = /* @__PURE__ */ new WeakMap;
  function fromCallback(callback) {
    const logic = {
      config: callback,
      start: (state, actorScope) => {
        const {
          self: self2,
          system,
          emit
        } = actorScope;
        const callbackState = {
          receivers: undefined,
          dispose: undefined
        };
        instanceStates.set(self2, callbackState);
        callbackState.dispose = callback({
          input: state.input,
          system,
          self: self2,
          sendBack: (event) => {
            if (self2.getSnapshot().status === "stopped") {
              return;
            }
            if (self2._parent) {
              system._relay(self2, self2._parent, event);
            }
          },
          receive: (listener) => {
            callbackState.receivers ??= new Set;
            callbackState.receivers.add(listener);
          },
          emit
        });
      },
      transition: (state, event, actorScope) => {
        const callbackState = instanceStates.get(actorScope.self);
        if (event.type === dist_xstateGuards.XSTATE_STOP) {
          state = {
            ...state,
            status: "stopped",
            error: undefined
          };
          instanceStates.delete(actorScope.self);
          callbackState.receivers?.clear();
          callbackState.dispose?.();
          return state;
        }
        callbackState.receivers?.forEach((receiver) => receiver(event));
        return state;
      },
      getInitialSnapshot: (_, input) => {
        return {
          status: "active",
          output: undefined,
          error: undefined,
          input
        };
      },
      getPersistedSnapshot: (snapshot) => snapshot,
      restoreSnapshot: (snapshot) => snapshot
    };
    return logic;
  }
  var XSTATE_OBSERVABLE_NEXT = "xstate.observable.next";
  var XSTATE_OBSERVABLE_ERROR = "xstate.observable.error";
  var XSTATE_OBSERVABLE_COMPLETE = "xstate.observable.complete";
  function fromObservable(observableCreator) {
    const logic = {
      config: observableCreator,
      transition: (snapshot, event) => {
        if (snapshot.status !== "active") {
          return snapshot;
        }
        switch (event.type) {
          case XSTATE_OBSERVABLE_NEXT: {
            const newSnapshot = {
              ...snapshot,
              context: event.data
            };
            return newSnapshot;
          }
          case XSTATE_OBSERVABLE_ERROR:
            return {
              ...snapshot,
              status: "error",
              error: event.data,
              input: undefined,
              _subscription: undefined
            };
          case XSTATE_OBSERVABLE_COMPLETE:
            return {
              ...snapshot,
              status: "done",
              input: undefined,
              _subscription: undefined
            };
          case dist_xstateGuards.XSTATE_STOP:
            snapshot._subscription.unsubscribe();
            return {
              ...snapshot,
              status: "stopped",
              input: undefined,
              _subscription: undefined
            };
          default:
            return snapshot;
        }
      },
      getInitialSnapshot: (_, input) => {
        return {
          status: "active",
          output: undefined,
          error: undefined,
          context: undefined,
          input,
          _subscription: undefined
        };
      },
      start: (state, {
        self: self2,
        system,
        emit
      }) => {
        if (state.status === "done") {
          return;
        }
        state._subscription = observableCreator({
          input: state.input,
          system,
          self: self2,
          emit
        }).subscribe({
          next: (value) => {
            system._relay(self2, self2, {
              type: XSTATE_OBSERVABLE_NEXT,
              data: value
            });
          },
          error: (err) => {
            system._relay(self2, self2, {
              type: XSTATE_OBSERVABLE_ERROR,
              data: err
            });
          },
          complete: () => {
            system._relay(self2, self2, {
              type: XSTATE_OBSERVABLE_COMPLETE
            });
          }
        });
      },
      getPersistedSnapshot: ({
        _subscription,
        ...state
      }) => state,
      restoreSnapshot: (state) => ({
        ...state,
        _subscription: undefined
      })
    };
    return logic;
  }
  function fromEventObservable(lazyObservable) {
    const logic = {
      config: lazyObservable,
      transition: (state, event) => {
        if (state.status !== "active") {
          return state;
        }
        switch (event.type) {
          case XSTATE_OBSERVABLE_ERROR:
            return {
              ...state,
              status: "error",
              error: event.data,
              input: undefined,
              _subscription: undefined
            };
          case XSTATE_OBSERVABLE_COMPLETE:
            return {
              ...state,
              status: "done",
              input: undefined,
              _subscription: undefined
            };
          case dist_xstateGuards.XSTATE_STOP:
            state._subscription.unsubscribe();
            return {
              ...state,
              status: "stopped",
              input: undefined,
              _subscription: undefined
            };
          default:
            return state;
        }
      },
      getInitialSnapshot: (_, input) => {
        return {
          status: "active",
          output: undefined,
          error: undefined,
          context: undefined,
          input,
          _subscription: undefined
        };
      },
      start: (state, {
        self: self2,
        system,
        emit
      }) => {
        if (state.status === "done") {
          return;
        }
        state._subscription = lazyObservable({
          input: state.input,
          system,
          self: self2,
          emit
        }).subscribe({
          next: (value) => {
            if (self2._parent) {
              system._relay(self2, self2._parent, value);
            }
          },
          error: (err) => {
            system._relay(self2, self2, {
              type: XSTATE_OBSERVABLE_ERROR,
              data: err
            });
          },
          complete: () => {
            system._relay(self2, self2, {
              type: XSTATE_OBSERVABLE_COMPLETE
            });
          }
        });
      },
      getPersistedSnapshot: ({
        _subscription,
        ...snapshot
      }) => snapshot,
      restoreSnapshot: (snapshot) => ({
        ...snapshot,
        _subscription: undefined
      })
    };
    return logic;
  }
  var XSTATE_PROMISE_RESOLVE = "xstate.promise.resolve";
  var XSTATE_PROMISE_REJECT = "xstate.promise.reject";
  var controllerMap = new WeakMap;
  function fromPromise(promiseCreator) {
    const logic = {
      config: promiseCreator,
      transition: (state, event, scope) => {
        if (state.status !== "active") {
          return state;
        }
        switch (event.type) {
          case XSTATE_PROMISE_RESOLVE: {
            const resolvedValue = event.data;
            return {
              ...state,
              status: "done",
              output: resolvedValue,
              input: undefined
            };
          }
          case XSTATE_PROMISE_REJECT:
            return {
              ...state,
              status: "error",
              error: event.data,
              input: undefined
            };
          case dist_xstateGuards.XSTATE_STOP: {
            controllerMap.get(scope.self)?.abort();
            controllerMap.delete(scope.self);
            return {
              ...state,
              status: "stopped",
              input: undefined
            };
          }
          default:
            return state;
        }
      },
      start: (state, {
        self: self2,
        system,
        emit
      }) => {
        if (state.status !== "active") {
          return;
        }
        const controller = new AbortController;
        controllerMap.set(self2, controller);
        const resolvedPromise = Promise.resolve(promiseCreator({
          input: state.input,
          system,
          self: self2,
          signal: controller.signal,
          emit
        }));
        resolvedPromise.then((response) => {
          if (self2.getSnapshot().status !== "active") {
            return;
          }
          controllerMap.delete(self2);
          system._relay(self2, self2, {
            type: XSTATE_PROMISE_RESOLVE,
            data: response
          });
        }, (errorData) => {
          if (self2.getSnapshot().status !== "active") {
            return;
          }
          controllerMap.delete(self2);
          system._relay(self2, self2, {
            type: XSTATE_PROMISE_REJECT,
            data: errorData
          });
        });
      },
      getInitialSnapshot: (_, input) => {
        return {
          status: "active",
          output: undefined,
          error: undefined,
          input
        };
      },
      getPersistedSnapshot: (snapshot) => snapshot,
      restoreSnapshot: (snapshot) => snapshot
    };
    return logic;
  }
  var emptyLogic = fromTransition((_) => {
    return;
  }, undefined);
  function createEmptyActor() {
    return dist_xstateGuards.createActor(emptyLogic);
  }
  exports.createEmptyActor = createEmptyActor;
  exports.fromCallback = fromCallback;
  exports.fromEventObservable = fromEventObservable;
  exports.fromObservable = fromObservable;
  exports.fromPromise = fromPromise;
  exports.fromTransition = fromTransition;
});

// node_modules/xstate/dist/assign-6e49963c.development.cjs.js
var require_assign_6e49963c_development_cjs = __commonJS(function(exports) {
  var dist_xstateGuards = require_raise_3e76cf12_development_cjs();
  function createSpawner(actorScope, {
    machine,
    context
  }, event, spawnedChildren) {
    const spawn = (src, options) => {
      if (typeof src === "string") {
        const logic = dist_xstateGuards.resolveReferencedActor(machine, src);
        if (!logic) {
          throw new Error(`Actor logic '${src}' not implemented in machine '${machine.id}'`);
        }
        const actorRef = dist_xstateGuards.createActor(logic, {
          id: options?.id,
          parent: actorScope.self,
          syncSnapshot: options?.syncSnapshot,
          input: typeof options?.input === "function" ? options.input({
            context,
            event,
            self: actorScope.self
          }) : options?.input,
          src,
          systemId: options?.systemId
        });
        spawnedChildren[actorRef.id] = actorRef;
        return actorRef;
      } else {
        const actorRef = dist_xstateGuards.createActor(src, {
          id: options?.id,
          parent: actorScope.self,
          syncSnapshot: options?.syncSnapshot,
          input: options?.input,
          src,
          systemId: options?.systemId
        });
        return actorRef;
      }
    };
    return (src, options) => {
      const actorRef = spawn(src, options);
      spawnedChildren[actorRef.id] = actorRef;
      actorScope.defer(() => {
        if (actorRef._processingStatus === dist_xstateGuards.ProcessingStatus.Stopped) {
          return;
        }
        actorRef.start();
      });
      return actorRef;
    };
  }
  function resolveAssign(actorScope, snapshot, actionArgs, actionParams, {
    assignment
  }) {
    if (!snapshot.context) {
      throw new Error("Cannot assign to undefined `context`. Ensure that `context` is defined in the machine config.");
    }
    const spawnedChildren = {};
    const assignArgs = {
      context: snapshot.context,
      event: actionArgs.event,
      spawn: createSpawner(actorScope, snapshot, actionArgs.event, spawnedChildren),
      self: actorScope.self,
      system: actorScope.system
    };
    let partialUpdate = {};
    if (typeof assignment === "function") {
      partialUpdate = assignment(assignArgs, actionParams);
    } else {
      for (const key of Object.keys(assignment)) {
        const propAssignment = assignment[key];
        partialUpdate[key] = typeof propAssignment === "function" ? propAssignment(assignArgs, actionParams) : propAssignment;
      }
    }
    const updatedContext = Object.assign({}, snapshot.context, partialUpdate);
    return [dist_xstateGuards.cloneMachineSnapshot(snapshot, {
      context: updatedContext,
      children: Object.keys(spawnedChildren).length ? {
        ...snapshot.children,
        ...spawnedChildren
      } : snapshot.children
    }), undefined, undefined];
  }
  function assign(assignment) {
    if (dist_xstateGuards.executingCustomAction) {
      console.warn("Custom actions should not call `assign()` directly, as it is not imperative. See https://stately.ai/docs/actions#built-in-actions for more details.");
    }
    function assign(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    assign.type = "xstate.assign";
    assign.assignment = assignment;
    assign.resolve = resolveAssign;
    return assign;
  }
  exports.assign = assign;
});

// node_modules/xstate/dist/StateMachine-a3dfb12d.development.cjs.js
var require_StateMachine_a3dfb12d_development_cjs = __commonJS(function(exports) {
  var dist_xstateGuards = require_raise_3e76cf12_development_cjs();
  var assign = require_assign_6e49963c_development_cjs();
  var cache = new WeakMap;
  function memo(object, key, fn) {
    let memoizedData = cache.get(object);
    if (!memoizedData) {
      memoizedData = {
        [key]: fn()
      };
      cache.set(object, memoizedData);
    } else if (!(key in memoizedData)) {
      memoizedData[key] = fn();
    }
    return memoizedData[key];
  }
  var EMPTY_OBJECT = {};
  var toSerializableAction = (action) => {
    if (typeof action === "string") {
      return {
        type: action
      };
    }
    if (typeof action === "function") {
      if ("resolve" in action) {
        return {
          type: action.type
        };
      }
      return {
        type: action.name
      };
    }
    return action;
  };

  class StateNode {
    constructor(config, options) {
      this.config = config;
      this.key = undefined;
      this.id = undefined;
      this.type = undefined;
      this.path = undefined;
      this.states = undefined;
      this.history = undefined;
      this.entry = undefined;
      this.exit = undefined;
      this.parent = undefined;
      this.machine = undefined;
      this.meta = undefined;
      this.output = undefined;
      this.order = -1;
      this.description = undefined;
      this.tags = [];
      this.transitions = undefined;
      this.always = undefined;
      this.parent = options._parent;
      this.key = options._key;
      this.machine = options._machine;
      this.path = this.parent ? this.parent.path.concat(this.key) : [];
      this.id = this.config.id || [this.machine.id, ...this.path].join(dist_xstateGuards.STATE_DELIMITER);
      this.type = this.config.type || (this.config.states && Object.keys(this.config.states).length ? "compound" : this.config.history ? "history" : "atomic");
      this.description = this.config.description;
      this.order = this.machine.idMap.size;
      this.machine.idMap.set(this.id, this);
      this.states = this.config.states ? dist_xstateGuards.mapValues(this.config.states, (stateConfig, key) => {
        const stateNode = new StateNode(stateConfig, {
          _parent: this,
          _key: key,
          _machine: this.machine
        });
        return stateNode;
      }) : EMPTY_OBJECT;
      if (this.type === "compound" && !this.config.initial) {
        throw new Error(`No initial state specified for compound state node "#${this.id}". Try adding { initial: "${Object.keys(this.states)[0]}" } to the state config.`);
      }
      this.history = this.config.history === true ? "shallow" : this.config.history || false;
      this.entry = dist_xstateGuards.toArray(this.config.entry).slice();
      this.exit = dist_xstateGuards.toArray(this.config.exit).slice();
      this.meta = this.config.meta;
      this.output = this.type === "final" || !this.parent ? this.config.output : undefined;
      this.tags = dist_xstateGuards.toArray(config.tags).slice();
    }
    _initialize() {
      this.transitions = dist_xstateGuards.formatTransitions(this);
      if (this.config.always) {
        this.always = dist_xstateGuards.toTransitionConfigArray(this.config.always).map((t) => dist_xstateGuards.formatTransition(this, dist_xstateGuards.NULL_EVENT, t));
      }
      Object.keys(this.states).forEach((key) => {
        this.states[key]._initialize();
      });
    }
    get definition() {
      return {
        id: this.id,
        key: this.key,
        version: this.machine.version,
        type: this.type,
        initial: this.initial ? {
          target: this.initial.target,
          source: this,
          actions: this.initial.actions.map(toSerializableAction),
          eventType: null,
          reenter: false,
          meta: this.initial.meta,
          description: this.initial.description,
          toJSON: () => ({
            target: this.initial.target.map((t) => `#${t.id}`),
            source: `#${this.id}`,
            actions: this.initial.actions.map(toSerializableAction),
            eventType: null,
            meta: this.initial.meta,
            description: this.initial.description
          })
        } : undefined,
        history: this.history,
        states: dist_xstateGuards.mapValues(this.states, (state) => state.definition),
        on: this.on,
        transitions: [...this.transitions.values()].flat().map((t) => ({
          ...t,
          actions: t.actions.map(toSerializableAction)
        })),
        entry: this.entry.map(toSerializableAction),
        exit: this.exit.map(toSerializableAction),
        meta: this.meta,
        order: this.order || -1,
        output: this.output,
        invoke: this.invoke,
        description: this.description,
        tags: this.tags
      };
    }
    toJSON() {
      return this.definition;
    }
    get invoke() {
      return memo(this, "invoke", () => dist_xstateGuards.toArray(this.config.invoke).map((invokeConfig, i) => {
        const {
          src,
          systemId
        } = invokeConfig;
        const resolvedId = invokeConfig.id ?? dist_xstateGuards.createInvokeId(this.id, i);
        const sourceName = typeof src === "string" ? src : `xstate.invoke.${dist_xstateGuards.createInvokeId(this.id, i)}`;
        return {
          ...invokeConfig,
          src: sourceName,
          id: resolvedId,
          systemId,
          toJSON() {
            const {
              onDone,
              onError,
              ...invokeDefValues
            } = invokeConfig;
            return {
              ...invokeDefValues,
              type: "xstate.invoke",
              src: sourceName,
              id: resolvedId
            };
          }
        };
      }));
    }
    get on() {
      return memo(this, "on", () => {
        const transitions = this.transitions;
        return [...transitions].flatMap(([descriptor, t]) => t.map((t) => [descriptor, t])).reduce((map, [descriptor, transition]) => {
          map[descriptor] = map[descriptor] || [];
          map[descriptor].push(transition);
          return map;
        }, {});
      });
    }
    get after() {
      return memo(this, "delayedTransitions", () => dist_xstateGuards.getDelayedTransitions(this));
    }
    get initial() {
      return memo(this, "initial", () => dist_xstateGuards.formatInitialTransition(this, this.config.initial));
    }
    next(snapshot, event) {
      const eventType = event.type;
      const actions = [];
      let selectedTransition;
      const candidates = memo(this, `candidates-${eventType}`, () => dist_xstateGuards.getCandidates(this, eventType));
      for (const candidate of candidates) {
        const {
          guard
        } = candidate;
        const resolvedContext = snapshot.context;
        let guardPassed = false;
        try {
          guardPassed = !guard || dist_xstateGuards.evaluateGuard(guard, resolvedContext, event, snapshot);
        } catch (err) {
          const guardType = typeof guard === "string" ? guard : typeof guard === "object" ? guard.type : undefined;
          throw new Error(`Unable to evaluate guard ${guardType ? `'${guardType}' ` : ""}in transition for event '${eventType}' in state node '${this.id}':
${err.message}`);
        }
        if (guardPassed) {
          actions.push(...candidate.actions);
          selectedTransition = candidate;
          break;
        }
      }
      return selectedTransition ? [selectedTransition] : undefined;
    }
    get events() {
      return memo(this, "events", () => {
        const {
          states
        } = this;
        const events = new Set(this.ownEvents);
        if (states) {
          for (const stateId of Object.keys(states)) {
            const state = states[stateId];
            if (state.states) {
              for (const event of state.events) {
                events.add(`${event}`);
              }
            }
          }
        }
        return Array.from(events);
      });
    }
    get ownEvents() {
      const keys = Object.keys(Object.fromEntries(this.transitions));
      const events = new Set(keys.filter((descriptor) => {
        return this.transitions.get(descriptor).some((transition) => !(!transition.target && !transition.actions.length && !transition.reenter));
      }));
      return Array.from(events);
    }
  }
  var STATE_IDENTIFIER = "#";

  class StateMachine {
    constructor(config, implementations) {
      this.config = config;
      this.version = undefined;
      this.schemas = undefined;
      this.implementations = undefined;
      this.options = undefined;
      this.__xstatenode = true;
      this.idMap = new Map;
      this.root = undefined;
      this.id = undefined;
      this.states = undefined;
      this.events = undefined;
      this.id = config.id || "(machine)";
      this.implementations = {
        actors: implementations?.actors ?? {},
        actions: implementations?.actions ?? {},
        delays: implementations?.delays ?? {},
        guards: implementations?.guards ?? {}
      };
      this.version = this.config.version;
      this.schemas = this.config.schemas;
      this.options = {
        maxIterations: Infinity,
        ...this.config.options
      };
      this.transition = this.transition.bind(this);
      this.getInitialSnapshot = this.getInitialSnapshot.bind(this);
      this.getPersistedSnapshot = this.getPersistedSnapshot.bind(this);
      this.restoreSnapshot = this.restoreSnapshot.bind(this);
      this.start = this.start.bind(this);
      this.root = new StateNode(config, {
        _key: this.id,
        _machine: this
      });
      this.root._initialize();
      dist_xstateGuards.formatRouteTransitions(this.root);
      this.states = this.root.states;
      this.events = this.root.events;
      if (!("output" in this.root) && Object.values(this.states).some((state) => state.type === "final" && ("output" in state))) {
        console.warn("Missing `machine.output` declaration (top-level final state with output detected)");
      }
    }
    provide(implementations) {
      const {
        actions,
        guards,
        actors,
        delays
      } = this.implementations;
      return new StateMachine(this.config, {
        actions: {
          ...actions,
          ...implementations.actions
        },
        guards: {
          ...guards,
          ...implementations.guards
        },
        actors: {
          ...actors,
          ...implementations.actors
        },
        delays: {
          ...delays,
          ...implementations.delays
        }
      });
    }
    resolveState(config) {
      const resolvedStateValue = dist_xstateGuards.resolveStateValue(this.root, config.value);
      const nodeSet = dist_xstateGuards.getAllStateNodes(dist_xstateGuards.getStateNodes(this.root, resolvedStateValue));
      return dist_xstateGuards.createMachineSnapshot({
        _nodes: [...nodeSet],
        context: config.context || {},
        children: {},
        status: dist_xstateGuards.isInFinalState(nodeSet, this.root) ? "done" : config.status || "active",
        output: config.output,
        error: config.error,
        historyValue: config.historyValue
      }, this);
    }
    transition(snapshot, event, actorScope) {
      return dist_xstateGuards.macrostep(snapshot, event, actorScope, []).snapshot;
    }
    microstep(snapshot, event, actorScope) {
      return dist_xstateGuards.macrostep(snapshot, event, actorScope, []).microsteps.map(([s]) => s);
    }
    getTransitionData(snapshot, event) {
      return dist_xstateGuards.transitionNode(this.root, snapshot.value, snapshot, event) || [];
    }
    _getPreInitialState(actorScope, initEvent, internalQueue) {
      const {
        context
      } = this.config;
      const preInitial = dist_xstateGuards.createMachineSnapshot({
        context: typeof context !== "function" && context ? context : {},
        _nodes: [this.root],
        children: {},
        status: "active"
      }, this);
      if (typeof context === "function") {
        const assignment = ({
          spawn,
          event,
          self: self2
        }) => context({
          spawn,
          input: event.input,
          self: self2
        });
        return dist_xstateGuards.resolveActionsAndContext(preInitial, initEvent, actorScope, [assign.assign(assignment)], internalQueue, undefined);
      }
      return preInitial;
    }
    getInitialSnapshot(actorScope, input) {
      const initEvent = dist_xstateGuards.createInitEvent(input);
      const internalQueue = [];
      let snapshot = dist_xstateGuards.createMachineSnapshot({
        context: typeof this.config.context !== "function" && this.config.context ? this.config.context : {},
        _nodes: [this.root],
        children: {},
        status: "active"
      }, this);
      try {
        snapshot = this._getPreInitialState(actorScope, initEvent, internalQueue);
        const [nextState] = dist_xstateGuards.initialMicrostep(this.root, snapshot, actorScope, initEvent, internalQueue);
        const {
          snapshot: macroState
        } = dist_xstateGuards.macrostep(nextState, initEvent, actorScope, internalQueue);
        return macroState;
      } catch (error) {
        return dist_xstateGuards.cloneMachineSnapshot(snapshot, {
          status: "error",
          error
        });
      }
    }
    start(snapshot) {
      Object.values(snapshot.children).forEach((child) => {
        if (child.getSnapshot().status === "active") {
          child.start();
        }
      });
    }
    getStateNodeById(stateId) {
      const fullPath = dist_xstateGuards.toStatePath(stateId);
      const relativePath = fullPath.slice(1);
      const resolvedStateId = dist_xstateGuards.isStateId(fullPath[0]) ? fullPath[0].slice(STATE_IDENTIFIER.length) : fullPath[0];
      const stateNode = this.idMap.get(resolvedStateId);
      if (!stateNode) {
        throw new Error(`Child state node '#${resolvedStateId}' does not exist on machine '${this.id}'`);
      }
      return dist_xstateGuards.getStateNodeByPath(stateNode, relativePath);
    }
    get definition() {
      return this.root.definition;
    }
    toJSON() {
      return this.definition;
    }
    getPersistedSnapshot(snapshot, options) {
      return dist_xstateGuards.getPersistedSnapshot(snapshot, options);
    }
    restoreSnapshot(snapshot, _actorScope) {
      const children = {};
      const snapshotChildren = snapshot.children;
      Object.keys(snapshotChildren).forEach((actorId) => {
        const actorData = snapshotChildren[actorId];
        const childState = actorData.snapshot;
        const src = actorData.src;
        const logic = typeof src === "string" ? dist_xstateGuards.resolveReferencedActor(this, src) : src;
        if (!logic) {
          return;
        }
        const actorRef = dist_xstateGuards.createActor(logic, {
          id: actorId,
          parent: _actorScope.self,
          syncSnapshot: actorData.syncSnapshot,
          snapshot: childState,
          src,
          systemId: actorData.systemId
        });
        children[actorId] = actorRef;
      });
      function resolveHistoryReferencedState(root, referenced) {
        if (referenced instanceof StateNode) {
          return referenced;
        }
        try {
          return root.machine.getStateNodeById(referenced.id);
        } catch {
          {
            console.warn(`Could not resolve StateNode for id: ${referenced.id}`);
          }
        }
      }
      function reviveHistoryValue(root, historyValue) {
        if (!historyValue || typeof historyValue !== "object") {
          return {};
        }
        const revived = {};
        for (const key in historyValue) {
          const arr = historyValue[key];
          for (const item of arr) {
            const resolved = resolveHistoryReferencedState(root, item);
            if (!resolved) {
              continue;
            }
            revived[key] ??= [];
            revived[key].push(resolved);
          }
        }
        return revived;
      }
      const revivedHistoryValue = reviveHistoryValue(this.root, snapshot.historyValue);
      const restoredSnapshot = dist_xstateGuards.createMachineSnapshot({
        ...snapshot,
        children,
        _nodes: Array.from(dist_xstateGuards.getAllStateNodes(dist_xstateGuards.getStateNodes(this.root, snapshot.value))),
        historyValue: revivedHistoryValue
      }, this);
      const seen = new Set;
      function reviveContext(contextPart, children) {
        if (seen.has(contextPart)) {
          return;
        }
        seen.add(contextPart);
        for (const key in contextPart) {
          const value = contextPart[key];
          if (value && typeof value === "object") {
            if ("xstate$$type" in value && value.xstate$$type === dist_xstateGuards.$$ACTOR_TYPE) {
              contextPart[key] = children[value.id];
              continue;
            }
            reviveContext(value, children);
          }
        }
      }
      reviveContext(restoredSnapshot.context, children);
      return restoredSnapshot;
    }
  }
  exports.StateMachine = StateMachine;
  exports.StateNode = StateNode;
});

// node_modules/xstate/dist/log-ef4ad2a1.development.cjs.js
var require_log_ef4ad2a1_development_cjs = __commonJS(function(exports) {
  var dist_xstateGuards = require_raise_3e76cf12_development_cjs();
  var assign = require_assign_6e49963c_development_cjs();
  function resolveEmit(_, snapshot, args, actionParams, {
    event: eventOrExpr
  }) {
    const resolvedEvent = typeof eventOrExpr === "function" ? eventOrExpr(args, actionParams) : eventOrExpr;
    return [snapshot, {
      event: resolvedEvent
    }, undefined];
  }
  function executeEmit(actorScope, {
    event
  }) {
    actorScope.defer(() => actorScope.emit(event));
  }
  function emit(eventOrExpr) {
    if (dist_xstateGuards.executingCustomAction) {
      console.warn("Custom actions should not call `emit()` directly, as it is not imperative. See https://stately.ai/docs/actions#built-in-actions for more details.");
    }
    function emit(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    emit.type = "xstate.emit";
    emit.event = eventOrExpr;
    emit.resolve = resolveEmit;
    emit.execute = executeEmit;
    return emit;
  }
  var SpecialTargets = /* @__PURE__ */ function(SpecialTargets) {
    SpecialTargets["Parent"] = "#_parent";
    SpecialTargets["Internal"] = "#_internal";
    return SpecialTargets;
  }({});
  function resolveSendTo(actorScope, snapshot, args, actionParams, {
    to,
    event: eventOrExpr,
    id,
    delay
  }, extra) {
    const delaysMap = snapshot.machine.implementations.delays;
    if (typeof eventOrExpr === "string") {
      throw new Error(`Only event objects may be used with sendTo; use sendTo({ type: "${eventOrExpr}" }) instead`);
    }
    const resolvedEvent = typeof eventOrExpr === "function" ? eventOrExpr(args, actionParams) : eventOrExpr;
    let resolvedDelay;
    if (typeof delay === "string") {
      const configDelay = delaysMap && delaysMap[delay];
      resolvedDelay = typeof configDelay === "function" ? configDelay(args, actionParams) : configDelay;
    } else {
      resolvedDelay = typeof delay === "function" ? delay(args, actionParams) : delay;
    }
    const resolvedTarget = typeof to === "function" ? to(args, actionParams) : to;
    let targetActorRef;
    if (typeof resolvedTarget === "string") {
      if (resolvedTarget === SpecialTargets.Parent) {
        targetActorRef = actorScope.self._parent;
      } else if (resolvedTarget === SpecialTargets.Internal) {
        targetActorRef = actorScope.self;
      } else if (resolvedTarget.startsWith("#_")) {
        targetActorRef = snapshot.children[resolvedTarget.slice(2)];
      } else {
        targetActorRef = extra.deferredActorIds?.includes(resolvedTarget) ? resolvedTarget : snapshot.children[resolvedTarget];
      }
      if (!targetActorRef) {
        throw new Error(`Unable to send event to actor '${resolvedTarget}' from machine '${snapshot.machine.id}'.`);
      }
    } else {
      targetActorRef = resolvedTarget || actorScope.self;
    }
    return [snapshot, {
      to: targetActorRef,
      targetId: typeof resolvedTarget === "string" ? resolvedTarget : undefined,
      event: resolvedEvent,
      id,
      delay: resolvedDelay
    }, undefined];
  }
  function retryResolveSendTo(_, snapshot, params) {
    if (typeof params.to === "string") {
      params.to = snapshot.children[params.to];
    }
  }
  function executeSendTo(actorScope, params) {
    actorScope.defer(() => {
      const {
        to,
        event,
        delay,
        id
      } = params;
      if (typeof delay === "number") {
        actorScope.system.scheduler.schedule(actorScope.self, to, event, delay, id);
        return;
      }
      actorScope.system._relay(actorScope.self, to, event.type === dist_xstateGuards.XSTATE_ERROR ? dist_xstateGuards.createErrorActorEvent(actorScope.self.id, event.data) : event);
    });
  }
  function sendTo(to, eventOrExpr, options) {
    if (dist_xstateGuards.executingCustomAction) {
      console.warn("Custom actions should not call `sendTo()` directly, as it is not imperative. See https://stately.ai/docs/actions#built-in-actions for more details.");
    }
    function sendTo(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    sendTo.type = "xstate.sendTo";
    sendTo.to = to;
    sendTo.event = eventOrExpr;
    sendTo.id = options?.id;
    sendTo.delay = options?.delay;
    sendTo.resolve = resolveSendTo;
    sendTo.retryResolve = retryResolveSendTo;
    sendTo.execute = executeSendTo;
    return sendTo;
  }
  function sendParent(event, options) {
    return sendTo(SpecialTargets.Parent, event, options);
  }
  function forwardTo(target, options) {
    if (!target || typeof target === "function") {
      const originalTarget = target;
      target = (...args) => {
        const resolvedTarget = typeof originalTarget === "function" ? originalTarget(...args) : originalTarget;
        if (!resolvedTarget) {
          throw new Error(`Attempted to forward event to undefined actor. This risks an infinite loop in the sender.`);
        }
        return resolvedTarget;
      };
    }
    return sendTo(target, ({
      event
    }) => event, options);
  }
  function resolveEnqueueActions(actorScope, snapshot, args, actionParams, {
    collect
  }) {
    const actions = [];
    const enqueue = function enqueue(action) {
      actions.push(action);
    };
    enqueue.assign = (...args) => {
      actions.push(assign.assign(...args));
    };
    enqueue.cancel = (...args) => {
      actions.push(dist_xstateGuards.cancel(...args));
    };
    enqueue.raise = (...args) => {
      actions.push(dist_xstateGuards.raise(...args));
    };
    enqueue.sendTo = (...args) => {
      actions.push(sendTo(...args));
    };
    enqueue.sendParent = (...args) => {
      actions.push(sendParent(...args));
    };
    enqueue.spawnChild = (...args) => {
      actions.push(dist_xstateGuards.spawnChild(...args));
    };
    enqueue.stopChild = (...args) => {
      actions.push(dist_xstateGuards.stopChild(...args));
    };
    enqueue.emit = (...args) => {
      actions.push(emit(...args));
    };
    collect({
      context: args.context,
      event: args.event,
      enqueue,
      check: (guard) => dist_xstateGuards.evaluateGuard(guard, snapshot.context, args.event, snapshot),
      self: actorScope.self,
      system: actorScope.system
    }, actionParams);
    return [snapshot, undefined, actions];
  }
  function enqueueActions(collect) {
    function enqueueActions(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    enqueueActions.type = "xstate.enqueueActions";
    enqueueActions.collect = collect;
    enqueueActions.resolve = resolveEnqueueActions;
    return enqueueActions;
  }
  function resolveLog(_, snapshot, actionArgs, actionParams, {
    value,
    label
  }) {
    return [snapshot, {
      value: typeof value === "function" ? value(actionArgs, actionParams) : value,
      label
    }, undefined];
  }
  function executeLog({
    logger
  }, {
    value,
    label
  }) {
    if (label) {
      logger(label, value);
    } else {
      logger(value);
    }
  }
  function log(value = ({
    context,
    event
  }) => ({
    context,
    event
  }), label) {
    function log(_args, _params) {
      {
        throw new Error(`This isn't supposed to be called`);
      }
    }
    log.type = "xstate.log";
    log.value = value;
    log.label = label;
    log.resolve = resolveLog;
    log.execute = executeLog;
    return log;
  }
  exports.SpecialTargets = SpecialTargets;
  exports.emit = emit;
  exports.enqueueActions = enqueueActions;
  exports.forwardTo = forwardTo;
  exports.log = log;
  exports.sendParent = sendParent;
  exports.sendTo = sendTo;
});

// node_modules/xstate/dist/xstate.development.cjs.js
var require_xstate_development_cjs = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dist_xstateActors = require_xstate_actors_development_cjs();
  var dist_xstateGuards = require_raise_3e76cf12_development_cjs();
  var StateMachine = require_StateMachine_a3dfb12d_development_cjs();
  var assign = require_assign_6e49963c_development_cjs();
  var log = require_log_ef4ad2a1_development_cjs();
  require_xstate_dev_development_cjs();
  function assertEvent(event, type) {
    const types = dist_xstateGuards.toArray(type);
    const matches = types.some((descriptor) => dist_xstateGuards.matchesEventDescriptor(event.type, descriptor));
    if (!matches) {
      const typesText = types.length === 1 ? `type matching "${types[0]}"` : `one of types matching "${types.join('", "')}"`;
      throw new Error(`Expected event ${JSON.stringify(event)} to have ${typesText}`);
    }
  }
  function createMachine(config, implementations) {
    return new StateMachine.StateMachine(config, implementations);
  }
  function mapState(snapshot, mapper) {
    const results = [];
    const findMapper = (currentMapper, nodePath) => {
      let mapper = currentMapper;
      for (const key of nodePath) {
        if (!mapper?.states) {
          return;
        }
        const states = mapper.states;
        if (!(key in states)) {
          return;
        }
        mapper = states[key];
      }
      return mapper;
    };
    const visited = new Set;
    for (const atomicNode of snapshot._nodes.filter(dist_xstateGuards.isAtomicStateNode)) {
      let current = atomicNode;
      while (current && !visited.has(current)) {
        visited.add(current);
        const nodeMapper = findMapper(mapper, current.path);
        if (nodeMapper?.map) {
          results.push({
            stateNode: current,
            result: nodeMapper.map(snapshot)
          });
        }
        current = current.parent;
      }
    }
    return results;
  }
  function createInertActorScope(actorLogic) {
    const self2 = dist_xstateGuards.createActor(actorLogic);
    const freshSystem = dist_xstateGuards.createSystem(self2, {
      clock: self2.system._clock,
      logger: self2.system._logger
    });
    self2.system = freshSystem;
    const inertActorScope = {
      self: self2,
      defer: () => {},
      id: "",
      logger: () => {},
      sessionId: "",
      stopChild: () => {},
      system: freshSystem,
      emit: () => {},
      actionExecutor: () => {}
    };
    return inertActorScope;
  }
  function getInitialSnapshot(actorLogic, ...[input]) {
    const actorScope = createInertActorScope(actorLogic);
    return actorLogic.getInitialSnapshot(actorScope, input);
  }
  function getNextSnapshot(actorLogic, snapshot, event) {
    const inertActorScope = createInertActorScope(actorLogic);
    inertActorScope.self._snapshot = snapshot;
    return actorLogic.transition(snapshot, event, inertActorScope);
  }
  function setup({
    schemas,
    actors,
    actions,
    guards,
    delays
  }) {
    return {
      assign: assign.assign,
      sendTo: log.sendTo,
      raise: dist_xstateGuards.raise,
      log: log.log,
      cancel: dist_xstateGuards.cancel,
      stopChild: dist_xstateGuards.stopChild,
      enqueueActions: log.enqueueActions,
      emit: log.emit,
      spawnChild: dist_xstateGuards.spawnChild,
      createStateConfig: (config) => config,
      createAction: (fn) => fn,
      createMachine: (config) => createMachine({
        ...config,
        schemas
      }, {
        actors,
        actions,
        guards,
        delays
      }),
      extend: (extended) => setup({
        schemas,
        actors,
        actions: {
          ...actions,
          ...extended.actions
        },
        guards: {
          ...guards,
          ...extended.guards
        },
        delays: {
          ...delays,
          ...extended.delays
        }
      })
    };
  }

  class SimulatedClock {
    constructor() {
      this.timeouts = new Map;
      this._now = 0;
      this._id = 0;
      this._flushing = false;
      this._flushingInvalidated = false;
    }
    now() {
      return this._now;
    }
    getId() {
      return this._id++;
    }
    setTimeout(fn, timeout) {
      this._flushingInvalidated = this._flushing;
      const id = this.getId();
      this.timeouts.set(id, {
        start: this.now(),
        timeout,
        fn
      });
      return id;
    }
    clearTimeout(id) {
      this._flushingInvalidated = this._flushing;
      this.timeouts.delete(id);
    }
    set(time) {
      if (this._now > time) {
        throw new Error("Unable to travel back in time");
      }
      this._now = time;
      this.flushTimeouts();
    }
    flushTimeouts() {
      if (this._flushing) {
        this._flushingInvalidated = true;
        return;
      }
      this._flushing = true;
      const sorted = [...this.timeouts].sort(([_idA, timeoutA], [_idB, timeoutB]) => {
        const endA = timeoutA.start + timeoutA.timeout;
        const endB = timeoutB.start + timeoutB.timeout;
        return endB > endA ? -1 : 1;
      });
      for (const [id, timeout] of sorted) {
        if (this._flushingInvalidated) {
          this._flushingInvalidated = false;
          this._flushing = false;
          this.flushTimeouts();
          return;
        }
        if (this.now() - timeout.start >= timeout.timeout) {
          this.timeouts.delete(id);
          timeout.fn.call(null);
        }
      }
      this._flushing = false;
    }
    increment(ms) {
      this._now += ms;
      this.flushTimeouts();
    }
  }
  function toPromise(actor) {
    return new Promise((resolve, reject) => {
      actor.subscribe({
        complete: () => {
          resolve(actor.getSnapshot().output);
        },
        error: reject
      });
    });
  }
  function transition(logic, snapshot, event) {
    const executableActions = [];
    const actorScope = createInertActorScope(logic);
    actorScope.actionExecutor = (action) => {
      executableActions.push(action);
    };
    const nextSnapshot = logic.transition(snapshot, event, actorScope);
    return [nextSnapshot, executableActions];
  }
  function initialTransition(logic, ...[input]) {
    const executableActions = [];
    const actorScope = createInertActorScope(logic);
    actorScope.actionExecutor = (action) => {
      executableActions.push(action);
    };
    const nextSnapshot = logic.getInitialSnapshot(actorScope, input);
    return [nextSnapshot, executableActions];
  }
  function getMicrosteps(machine, snapshot, event) {
    const actorScope = createInertActorScope(machine);
    const {
      microsteps
    } = dist_xstateGuards.macrostep(snapshot, event, actorScope, []);
    return microsteps;
  }
  function getInitialMicrosteps(machine, ...[input]) {
    const actorScope = createInertActorScope(machine);
    const initEvent = dist_xstateGuards.createInitEvent(input);
    const internalQueue = [];
    const preInitialSnapshot = machine._getPreInitialState(actorScope, initEvent, internalQueue);
    const first = dist_xstateGuards.initialMicrostep(machine.root, preInitialSnapshot, actorScope, initEvent, internalQueue);
    const {
      microsteps
    } = dist_xstateGuards.macrostep(first[0], initEvent, actorScope, internalQueue);
    return [first, ...microsteps];
  }
  function getNextTransitions(state) {
    const potentialTransitions = [];
    const atomicStates = state._nodes.filter(dist_xstateGuards.isAtomicStateNode);
    const visited = new Set;
    for (const stateNode of atomicStates) {
      for (const s of [stateNode].concat(dist_xstateGuards.getProperAncestors(stateNode, undefined))) {
        if (visited.has(s.id)) {
          continue;
        }
        visited.add(s.id);
        for (const [, transitions] of s.transitions) {
          potentialTransitions.push(...transitions);
        }
        if (s.always) {
          potentialTransitions.push(...s.always);
        }
      }
    }
    return potentialTransitions;
  }
  var defaultWaitForOptions = {
    timeout: Infinity
  };
  function waitFor(actorRef, predicate, options) {
    const resolvedOptions = {
      ...defaultWaitForOptions,
      ...options
    };
    return new Promise((res, rej) => {
      const {
        signal
      } = resolvedOptions;
      if (signal?.aborted) {
        rej(signal.reason);
        return;
      }
      let done = false;
      if (resolvedOptions.timeout < 0) {
        console.error("`timeout` passed to `waitFor` is negative and it will reject its internal promise immediately.");
      }
      const handle = resolvedOptions.timeout === Infinity ? undefined : setTimeout(() => {
        dispose();
        rej(new Error(`Timeout of ${resolvedOptions.timeout} ms exceeded`));
      }, resolvedOptions.timeout);
      const dispose = () => {
        clearTimeout(handle);
        done = true;
        sub?.unsubscribe();
        if (abortListener) {
          signal.removeEventListener("abort", abortListener);
        }
      };
      function checkEmitted(emitted) {
        if (predicate(emitted)) {
          dispose();
          res(emitted);
        }
      }
      let abortListener;
      let sub;
      checkEmitted(actorRef.getSnapshot());
      if (done) {
        return;
      }
      if (signal) {
        abortListener = () => {
          dispose();
          rej(signal.reason);
        };
        signal.addEventListener("abort", abortListener);
      }
      sub = actorRef.subscribe({
        next: checkEmitted,
        error: (err) => {
          dispose();
          rej(err);
        },
        complete: () => {
          dispose();
          rej(new Error(`Actor terminated without satisfying predicate`));
        }
      });
      if (done) {
        sub.unsubscribe();
      }
    });
  }
  exports.createEmptyActor = dist_xstateActors.createEmptyActor;
  exports.fromCallback = dist_xstateActors.fromCallback;
  exports.fromEventObservable = dist_xstateActors.fromEventObservable;
  exports.fromObservable = dist_xstateActors.fromObservable;
  exports.fromPromise = dist_xstateActors.fromPromise;
  exports.fromTransition = dist_xstateActors.fromTransition;
  exports.Actor = dist_xstateGuards.Actor;
  exports.__unsafe_getAllOwnEventDescriptors = dist_xstateGuards.getAllOwnEventDescriptors;
  exports.and = dist_xstateGuards.and;
  exports.cancel = dist_xstateGuards.cancel;
  exports.createActor = dist_xstateGuards.createActor;
  exports.getStateNodes = dist_xstateGuards.getStateNodes;
  exports.interpret = dist_xstateGuards.interpret;
  exports.isMachineSnapshot = dist_xstateGuards.isMachineSnapshot;
  exports.matchesState = dist_xstateGuards.matchesState;
  exports.not = dist_xstateGuards.not;
  exports.or = dist_xstateGuards.or;
  exports.pathToStateValue = dist_xstateGuards.pathToStateValue;
  exports.raise = dist_xstateGuards.raise;
  exports.spawnChild = dist_xstateGuards.spawnChild;
  exports.stateIn = dist_xstateGuards.stateIn;
  exports.stop = dist_xstateGuards.stop;
  exports.stopChild = dist_xstateGuards.stopChild;
  exports.toObserver = dist_xstateGuards.toObserver;
  exports.StateMachine = StateMachine.StateMachine;
  exports.StateNode = StateMachine.StateNode;
  exports.assign = assign.assign;
  exports.SpecialTargets = log.SpecialTargets;
  exports.emit = log.emit;
  exports.enqueueActions = log.enqueueActions;
  exports.forwardTo = log.forwardTo;
  exports.log = log.log;
  exports.sendParent = log.sendParent;
  exports.sendTo = log.sendTo;
  exports.SimulatedClock = SimulatedClock;
  exports.assertEvent = assertEvent;
  exports.createMachine = createMachine;
  exports.getInitialMicrosteps = getInitialMicrosteps;
  exports.getInitialSnapshot = getInitialSnapshot;
  exports.getMicrosteps = getMicrosteps;
  exports.getNextSnapshot = getNextSnapshot;
  exports.getNextTransitions = getNextTransitions;
  exports.initialTransition = initialTransition;
  exports.mapState = mapState;
  exports.setup = setup;
  exports.toPromise = toPromise;
  exports.transition = transition;
  exports.waitFor = waitFor;
});

// src/web/main.ts
import { spawn } from "node:child_process";
import { dirname as dirname2, join as join7 } from "node:path";

// src/web/spawn.ts
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, extname, isAbsolute, join } from "node:path";
var WIN_DIRECT = [".exe", ".com"];
function resolveProgram(program, env, platform, exists) {
  const win = platform === "win32";
  if (win && extname(program) && !WIN_DIRECT.includes(extname(program).toLowerCase()))
    return null;
  const exts = win ? extname(program) ? [""] : WIN_DIRECT : [""];
  if (isAbsolute(program) || program.includes("/") || win && program.includes("\\")) {
    for (const e of exts)
      if (exists(program + e))
        return program + e;
    return null;
  }
  const sep = win ? ";" : delimiter;
  for (const dir of (env.PATH ?? env.Path ?? "").split(sep)) {
    if (!dir)
      continue;
    for (const e of exts) {
      const p = join(dir, program + e);
      if (exists(p))
        return p;
    }
  }
  return null;
}
function spawnPlan(program, args, env, platform, exists) {
  if (platform !== "win32")
    return { file: program, args, shell: false };
  const file = resolveProgram(program, env, platform, exists);
  if (file === null)
    return { refuse: `${program} not found as .exe or .com (a .cmd or .bat shim needs cmd.exe, which would split the arguments)` };
  if (!WIN_DIRECT.includes(extname(file).toLowerCase()))
    return { refuse: `${file}: only .exe and .com programs are started on Windows` };
  return { file, args, shell: false };
}
function fileExists(platform) {
  return (p) => {
    try {
      accessSync(p, platform === "win32" ? constants.F_OK : constants.X_OK);
      return statSync(p).isFile();
    } catch {
      return false;
    }
  };
}
function childEnv(env, secrets, platform) {
  const norm = (k) => platform === "win32" ? k.toUpperCase() : k;
  const drop = new Set(secrets.map(norm));
  return Object.fromEntries(Object.entries(env).filter((e) => e[1] !== undefined && !drop.has(norm(e[0]))));
}

// src/web/main.ts
import { fileURLToPath } from "node:url";

// src/web/cli.ts
import { closeSync as closeSync3, fstatSync as fstatSync2, openSync as openSync3, readFileSync as readFileSync4, statSync as statSync3 } from "node:fs";
import { basename as basename2, dirname, join as join6, resolve } from "node:path";

// src/web/calendar.ts
function isCalendarDay(y, m, d) {
  if (![y, m, d].every(Number.isInteger) || y < 1 || y > 9999 || m < 1 || m > 12 || d < 1)
    return false;
  return d <= new Date(Date.UTC(2000, m, 0)).getUTCDate() - (m === 2 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 1 : 0);
}

// src/web/numbers.ts
var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
var MON = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?`;
var ISO = /(?<![\p{L}\p{N}])(\d{4})-(\d{2})-(\d{2})(?=T\d|[^\p{L}\p{N}]|$)/gu;
var DMY = new RegExp(String.raw`(?<![\p{L}\p{N}])(\d{1,2})(?:st|nd|rd|th)?\s+${MON},?\s+(\d{4})(?![\p{L}\p{N}])`, "giu");
var MDY = new RegExp(String.raw`(?<![\p{L}\p{N}])${MON}\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?![\p{L}\p{N}])`, "giu");
var DOTTED = /(?<![\p{L}\p{N}.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?![\p{N}]|\.\d)/gu;
var SLASHED = /(?<![\p{L}\p{N}/.])(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\p{N}/]|\.\d)/gu;
var MULT_WORDS = "[Tt]housand|[Mm]illion|[Bb]illion|[Tt]rillion|bn|mn|BN|MN";
var NUM = new RegExp(String.raw`(?:(?<![\p{L}\p{N}])([-−]))?[$€£]?(?<![\p{L}\p{N}_]|\p{L}-|\d[.,])(\d{1,3}(?:,\d{3})+|\d+|(?=\.\d))(\.\d+)?(?:\s?(%|[Pp]ercent\b|[Pp]er cent\b|(?:${MULT_WORDS})\b|[kKmMbBtT](?![\p{L}\p{N}])))?(?:(?:[KMGTP]i?B|kb|[kKMG]Hz|ms|vCPU|CPU|CU|px|kg|mg|ml|km|cm|mm|h|s|x)(?![\p{L}\p{N}]))?(?![\p{L}\p{N}]|[.,]\d|-\p{Lu})`, "gu");
var MULT = new Map([["k", 3], ["thousand", 3], ["m", 6], ["mn", 6], ["million", 6], ["b", 9], ["bn", 9], ["billion", 9], ["t", 12], ["trillion", 12]]);
var UNITS = new Map(Object.entries({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }));
var TENS = new Map(Object.entries({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }));
var SCALES = new Map([["thousand", 3], ["million", 6], ["mn", 6], ["billion", 9], ["bn", 9], ["trillion", 12]]);
var WORD_NAMES = [...UNITS.keys(), ...TENS.keys(), "hundred", ...SCALES.keys()].join("|");
var WORD_RUN = new RegExp(String.raw`(?<![\p{L}\p{N}-])(?:${WORD_NAMES})(?:(?:-|\s+|\s+and\s+)(?:${WORD_NAMES}))*(?![\p{L}\p{N}]|-\p{L})(\s*%|\s+per\s?cent(?![\p{L}]))?`, "giu");
function wordQuantities(run) {
  const toks = [...run.matchAll(/\p{L}+/gu)].map((m) => ({ w: m[0].toLowerCase(), at: m.index, end: m.index + m[0].length }));
  const unit = (i, max) => {
    const v = toks[i] === undefined ? undefined : UNITS.get(toks[i].w);
    return v !== undefined && v <= max ? v : undefined;
  };
  const sub100 = (i) => {
    const u = unit(i, 19);
    if (u !== undefined && u > 0)
      return { v: u, next: i + 1 };
    const t = toks[i] === undefined ? undefined : TENS.get(toks[i].w);
    if (t === undefined)
      return null;
    const after = unit(i + 1, 9);
    return after !== undefined && after > 0 ? { v: t + after, next: i + 2 } : { v: t, next: i + 1 };
  };
  const andThen = (i, f) => f(i) ?? (toks[i]?.w === "and" ? f(i + 1) : null);
  const group = (i) => {
    if (toks[i]?.w === "zero")
      return { v: 0, next: i + 1 };
    if (toks[i]?.w === "hundred") {
      const rest = andThen(i + 1, sub100);
      return rest ? { v: 100 + rest.v, next: rest.next } : { v: 100, next: i + 1 };
    }
    const u = unit(i, 9);
    if (u !== undefined && toks[i + 1]?.w === "hundred") {
      const rest = andThen(i + 2, sub100);
      return rest ? { v: u * 100 + rest.v, next: rest.next } : { v: u * 100, next: i + 2 };
    }
    return sub100(i);
  };
  const out = [];
  let i = 0;
  while (i < toks.length) {
    let total = 0;
    let last = Infinity;
    let j = i;
    let end = -1;
    for (;; ) {
      const g = j === i ? group(j) : andThen(j, group);
      if (g === null)
        break;
      const scale = SCALES.get(toks[g.next]?.w ?? "");
      if (scale !== undefined && scale < last) {
        total += g.v * 10 ** scale;
        last = scale;
        j = g.next + 1;
        end = j - 1;
        continue;
      }
      total += g.v;
      end = g.next - 1;
      break;
    }
    if (end === -1) {
      i++;
      continue;
    }
    out.push({ start: toks[i].at, end: toks[end].end, value: total, words: end - i + 1 });
    i = end + 1;
  }
  return out;
}
function pad(n) {
  return String(n).padStart(2, "0");
}
function dateKey(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31)
    return null;
  if (!isCalendarDay(y, m, d))
    return "x";
  return "d:" + y + "-" + pad(m) + "-" + pad(d);
}
function exactKey(negative, digits, exp, unit) {
  let d = digits.replace(/^0+/, "");
  if (d === "")
    return "n:0e0" + unit;
  while (d.endsWith("0")) {
    d = d.slice(0, -1);
    exp++;
  }
  return "n:" + (negative ? "-" : "") + d + "e" + exp + unit;
}
function intKey(n) {
  return exactKey(false, String(n), 0, "");
}
function extractNumbers(text, words = "none") {
  const out = [];
  let rest = text;
  const blank = (s, at, len) => s.slice(0, at) + " ".repeat(len) + s.slice(at + len);
  const take = (re, f) => {
    re.lastIndex = 0;
    for (const m of [...rest.matchAll(re)]) {
      const key = f(m);
      if (key === null)
        continue;
      out.push({ raw: m[0], kind: "date", key: key === "x" ? "x:" + m[0].toLowerCase().replace(/\s+/g, " ") : key, at: m.index });
      rest = blank(rest, m.index, m[0].length);
    }
  };
  take(ISO, (m) => dateKey(Number(m[1]), Number(m[2]), Number(m[3])));
  take(DMY, (m) => dateKey(Number(m[3]), MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, Number(m[1])));
  take(DOTTED, (m) => dateKey(Number(m[3]), Number(m[2]), Number(m[1])));
  take(SLASHED, (m) => Number(m[2]) > 12 ? dateKey(Number(m[3]), Number(m[1]), Number(m[2])) : dateKey(Number(m[3]), Number(m[2]), Number(m[1])));
  take(MDY, (m) => dateKey(Number(m[3]), MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, Number(m[2])));
  NUM.lastIndex = 0;
  for (const m of rest.matchAll(NUM)) {
    const int = m[2].replace(/,/g, "");
    const frac = (m[3] ?? "").slice(1);
    const unit = (m[4] ?? "").toLowerCase();
    const percent = unit === "%" || unit.startsWith("per");
    const exp = (MULT.get(unit) ?? 0) - frac.length;
    out.push({ raw: m[0], kind: "number", key: exactKey(m[1] !== undefined, int + frac, exp, percent ? "%" : ""), at: m.index });
  }
  if (words !== "none") {
    WORD_RUN.lastIndex = 0;
    for (const m of text.matchAll(WORD_RUN)) {
      const percent = m[1] !== undefined;
      const run = percent ? m[0].slice(0, m[0].length - m[1].length) : m[0];
      const qs = wordQuantities(run);
      qs.forEach((q, k) => {
        const pct = percent && k === qs.length - 1;
        if (words === "counts" && q.value === 1 && q.words === 1 && !pct)
          return;
        out.push({ raw: pct ? run.slice(q.start) + m[1] : run.slice(q.start, q.end), kind: "number", key: exactKey(false, String(q.value), 0, pct ? "%" : ""), at: m.index + q.start });
      });
    }
  }
  return out;
}
function quoteKeys(quote) {
  const keys = new Set;
  for (const t of extractNumbers(quote, "all")) {
    keys.add(t.key);
    if (t.key.startsWith("d:"))
      for (const part of t.key.slice(2).split("-"))
        keys.add(intKey(Number(part)));
  }
  return keys;
}
var FUNCTION_WORDS = new Set(["for", "of", "in", "on", "to", "by", "with", "at", "from", "as", "per", "vs", "versus", "the", "a", "an"]);
function shape(tok) {
  const t = tok.replace(/^[("'“‘]+|[)"'”’.:;!?]+$/g, "");
  if (/^[-−$€£]?\d[\d,.]*(?:%|[kKmMbB])?$/.test(t))
    return "N";
  if (FUNCTION_WORDS.has(t.toLowerCase()))
    return t.toLowerCase();
  if (/\p{Lu}|\d/u.test(t))
    return "C";
  return "w";
}
function listCounts(quote) {
  const out = new Set;
  for (const sentence of quote.split(/(?<=[.;:!?])\s+(?=\p{Lu})/u)) {
    const parts = sentence.split(/\s*,\s*(?:and|or)\s+|\s+(?:and|or)\s+|\s*,\s*/u).map((p) => p.trim().split(/\s+/).filter((w) => w !== "")).filter((p) => p.length > 0);
    if (parts.length < 2 || !/(?:^|[\s,])(?:and|or)\s+\S+(?:\s+\S+){0,8}[.;:!?"”]*\s*$/u.test(sentence))
      continue;
    const last = parts[parts.length - 1].map(shape);
    let n = 1;
    for (let i = parts.length - 2;i >= 0; i--) {
      const p = parts[i].map(shape);
      if (p.length < last.length || p.slice(p.length - last.length).join(" ") !== last.join(" "))
        break;
      n++;
    }
    if (n >= 2)
      out.add(n);
  }
  return out;
}
function ownCounts(text) {
  const out = listCounts(text);
  for (const m of text.matchAll(/\b[Ff]indings?\s+#?\d{1,9}((?:\s*(?:,\s*(?:and\s+)?|and\s+)#?\d{1,9})+)/g))
    out.add(1 + (m[1].match(/\d{1,9}/g) ?? []).length);
  return out;
}
var UNIT_NEXT = /^\s*(?:%|per\s?cent(?![\p{L}])|(?:thousand|million|billion|trillion|bn|mn|k|m|b|t|x|times|kg|g|mg|lbs?|oz|tons?|tonnes?|km|cm|mm|mi|miles?|ft|feet|kb|mb|gb|tb|ms|s|h|min|secs?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|usd|eur|gbp|dollars?|euros?|pounds?|cents?|per)(?![\p{L}\p{N}])|\/)/iu;
var UNIT_BEFORE = /(?:(?<![\p{L}])(?:USD|EUR|GBP|US\$)|[$€£])\s*$/u;
function numbersNotInQuotes(finding, quotes, own = "") {
  const have = new Set;
  const derived = new Set([...ownCounts(own)].map(intKey));
  for (const q of quotes)
    for (const k of quoteKeys(q))
      have.add(k);
  const listed = new Set;
  for (const q of quotes)
    for (const n of listCounts(q))
      listed.add(intKey(n));
  const missing = [];
  for (const t of extractNumbers(finding, "counts")) {
    if (have.has(t.key) || missing.includes(t.raw.trim()))
      continue;
    const unit = UNIT_NEXT.test(finding.slice(t.at + t.raw.length)) || UNIT_BEFORE.test(finding.slice(0, t.at));
    if (!unit && listed.has(t.key) && /^(?:\d{1,9}|\p{L}[\p{L}\s-]*)$/u.test(t.raw.trim()))
      continue;
    if (!unit && /^\p{L}/u.test(t.raw) && derived.has(t.key))
      continue;
    missing.push(t.raw.trim());
  }
  return missing;
}

// src/web/refs.ts
var PREFIX_RE = /^(?:(?:key\s+)?(?:findings?|claims?)|KF)\s*/iu;
var GAP_RE = /^gaps?(?:\s+pass)?(?:\s+rows?(?:\s+\d{1,9})?)?(?![\p{L}\p{N}])/iu;
var ID_RE = /^#?(\d{1,9})(?![\p{L}\p{N}])/u;
var RANGE_SEP_RE = /^\s*(?:-|–|—|to(?![\p{L}]))\s*/iu;
var LIST_SEP_RE = /^\s*(?:,|;|&|\+|and(?![\p{L}]))\s*|^\s+/iu;
var BAD_ID_RE = /^#?\d/u;
function parseAnswer(s) {
  const r = parseRefs(s);
  if (r === null || r === "malformed")
    return r;
  const tail = s.slice(r.end);
  if (/^\s*\.?\s*$/u.test(tail) || /^\s*(?:\(|[;,]\s*[\p{L}"'“]|\s(?:-|–|—)\s|(?:–|—)\s*)/u.test(tail))
    return r;
  return null;
}
function parseRefs(s, inline = false) {
  const refs = { numbers: new Set, ranges: [], gap: false };
  let i = 0;
  let items = 0;
  const atom = () => {
    const rest = s.slice(i);
    const g = inline ? null : GAP_RE.exec(rest);
    if (g) {
      refs.gap = true;
      i += g[0].length;
      return true;
    }
    const p = PREFIX_RE.exec(rest);
    const at = i + (p ? p[0].length : 0);
    const id = ID_RE.exec(s.slice(at));
    if (!id)
      return p || BAD_ID_RE.test(rest) ? null : false;
    let j = at + id[0].length;
    const lo = Number(id[1]);
    const sep = RANGE_SEP_RE.exec(s.slice(j));
    if (sep) {
      const hi = ID_RE.exec(s.slice(j + sep[0].length));
      if (hi) {
        if (Number(hi[1]) < lo)
          return null;
        j += sep[0].length + hi[0].length;
        if (Number(hi[1]) === lo)
          refs.numbers.add(lo);
        else
          refs.ranges.push([lo, Number(hi[1])]);
        i = j;
        return true;
      }
      const after = s.slice(j + sep[0].length);
      if (BAD_ID_RE.test(after))
        return null;
      if (/^\s*(?:$|[),;&+])/u.test(after))
        return null;
    }
    refs.numbers.add(lo);
    i = j;
    return true;
  };
  const item = () => {
    if (s[i] !== "(")
      return atom();
    const open = i;
    const kept = { numbers: new Set(refs.numbers), ranges: [...refs.ranges], gap: refs.gap };
    i++;
    while (s[i] === " ")
      i++;
    let n = 0;
    for (;; ) {
      const r = atom();
      if (r === null)
        return null;
      if (r === false)
        break;
      n++;
      const sep = LIST_SEP_RE.exec(s.slice(i));
      const after = sep ? s.slice(i + sep[0].length) : "";
      if (sep && after[0] !== ")" && after !== "") {
        const save = i;
        i += sep[0].length;
        const peek = s.slice(i);
        if (GAP_RE.test(peek) || PREFIX_RE.test(peek) || ID_RE.test(peek))
          continue;
        if (BAD_ID_RE.test(peek))
          return null;
        i = save;
      }
      break;
    }
    while (s[i] === " ")
      i++;
    if (n > 0 && s[i] === ")") {
      i++;
      return true;
    }
    if (n > 0 && !s.slice(i).includes(")"))
      return null;
    i = open;
    refs.numbers = kept.numbers;
    refs.ranges = kept.ranges;
    refs.gap = kept.gap;
    return false;
  };
  for (;; ) {
    const r = item();
    if (r === null)
      return "malformed";
    if (r === false)
      break;
    items++;
    const sep = LIST_SEP_RE.exec(s.slice(i));
    if (!sep)
      break;
    const next = s.slice(i + sep[0].length);
    if (next === "") {
      i += sep[0].length;
      break;
    }
    if (!inline && GAP_RE.test(next) || PREFIX_RE.test(next) || ID_RE.test(next) || !inline && next[0] === "(" && /^\(\s*(?:gaps?|(?:(?:key\s+)?(?:findings?|claims?)|KF)?\s*#?\d)/iu.test(next)) {
      i += sep[0].length;
      continue;
    }
    if (BAD_ID_RE.test(next))
      return "malformed";
    break;
  }
  if (items === 0)
    return null;
  return { refs, end: i };
}
function allIn(refs, ids) {
  if (![...refs.numbers].every((n) => ids.has(n)))
    return false;
  for (const [lo, hi] of refs.ranges) {
    if (hi < lo || hi - lo + 1 > ids.size)
      return false;
    for (let n = lo;n <= hi; n++)
      if (!ids.has(n))
        return false;
  }
  return true;
}

// src/web/quotes.ts
function normalise(s) {
  return s.replace(/\\([!-/:-@[-`{-~])/g, "$1").replace(/\[([^\]\n]*)\]\([^)\s]*\)/g, "$1").replace(/[\u00a0\u2007\u202f]/g, " ").replace(/["'\u2018\u2019\u201a\u201b\u201c\u201d\u201e\u201f\u2032\u2033\u00ab\u00bb]/g, "'").replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-").replace(/[*_]/g, "").replace(/\|/g, " ").replace(/\s+/g, " ").toLowerCase().trim();
}
function partsOf(quote) {
  return quote.split(/\.\.\.|\u2026/).map(normalise).filter((p) => p !== "");
}
var WORD = /[\p{L}\p{N}]/u;
var NO_SPACE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
var DIGIT = /\d/;
function bounded(page, k, p) {
  const first = p[0];
  const last = p[p.length - 1];
  const e = k + p.length;
  const before = page[k - 1] ?? " ";
  const after = page[e] ?? " ";
  const joins = (a, b) => WORD.test(a) && WORD.test(b) && !NO_SPACE.test(a) && !NO_SPACE.test(b);
  if (joins(before, first) || joins(last, after))
    return false;
  if (DIGIT.test(first) && /[.,]/.test(before) && DIGIT.test(page[k - 2] ?? ""))
    return false;
  if (DIGIT.test(last) && /[.,]/.test(after) && DIGIT.test(page[e + 1] ?? ""))
    return false;
  return true;
}
function quoteIn(normPage, quote) {
  const parts = partsOf(quote);
  if (parts.length === 0)
    return false;
  let at = 0;
  for (const p of parts) {
    let k = normPage.indexOf(p, at);
    while (k !== -1 && !bounded(normPage, k, p))
      k = normPage.indexOf(p, k + 1);
    if (k === -1)
      return false;
    at = k + p.length;
  }
  return true;
}
function tooShort(quote) {
  const parts = partsOf(quote);
  return parts.length === 0 || parts.some((p) => p.split(" ").filter((w) => WORD.test(w)).length < 2 && p.replace(/ /g, "").length < 8);
}
var QUOTE_MAX = 300;
function cutText(s, n = QUOTE_MAX) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? one.slice(0, n - 1) + "…" : one;
}
var LIST = /^(\s*)(?:[-*+]|\d{1,9}[.)])(?:\s|$)/;
var ATX = /^ {0,3}#{1,6}(?:[ \t]|$)/;
var FINDINGS = /^key (?:findings|claims)/i;
function indentOf(ws) {
  return ws.replace(/\t/g, "    ").length;
}
function units(lines, fenced, headings) {
  const out = [];
  let cur = null;
  let findingsLevel = null;
  let section = null;
  let prevBlank = false;
  const close = () => {
    if (cur)
      out.push({ start: cur.start, text: cur.parts.join(`
`), finding: cur.finding, section: cur.section });
    cur = null;
  };
  lines.forEach((l, i) => {
    if (fenced.has(i))
      return;
    const h = headings.get(i);
    if (h || ATX.test(l)) {
      close();
      if (h) {
        if (findingsLevel !== null && h.level <= findingsLevel)
          findingsLevel = section = null;
        if (FINDINGS.test(h.title)) {
          findingsLevel = h.level;
          section = i;
        }
      }
      prevBlank = false;
      return;
    }
    const blank = l.trim() === "";
    const m = LIST.exec(l);
    if (m && (cur === null || indentOf(m[1]) <= cur.indent)) {
      close();
      cur = { start: i, text: "", finding: findingsLevel !== null, section, indent: indentOf(m[1]), parts: [l] };
    } else if (cur !== null && !blank && (m || /^\s/.test(l) || !prevBlank)) {
      cur.parts.push(l);
    } else if (!blank) {
      close();
      out.push({ start: i, text: l, finding: false, section });
    }
    prevBlank = blank;
  });
  close();
  return out;
}
var OPEN_MARK = /["\u201c]/;
var CLOSE_MARK = /["\u201d]/g;
var JOIN = /["\u201d]\s*(?:(?:,|;|\/|\+|&|\band\b|\bplus\b|\balso\b)\s*(?:\p{L}[\p{L} ]{0,24}:\s*)?|\p{L}[\p{L} ]{0,24}:\s*)["\u201c]/giu;
function extractQuotes(text) {
  const quotes = [];
  let rest = "";
  let pos = 0;
  const re = /\bquote:\s*/gi;
  const starts = [];
  for (let m = re.exec(text);m !== null; m = re.exec(text)) {
    if (OPEN_MARK.test(text[m.index + m[0].length] ?? ""))
      starts.push({ at: m.index, body: m.index + m[0].length + 1 });
  }
  starts.forEach((s, k) => {
    const limit = k + 1 < starts.length ? starts[k + 1].at : text.length;
    const seg = text.slice(s.body, limit);
    let end = -1;
    for (let m = CLOSE_MARK.exec(seg);m !== null; m = CLOSE_MARK.exec(seg))
      end = m.index;
    CLOSE_MARK.lastIndex = 0;
    const q = end === -1 ? seg : seg.slice(0, end);
    quotes.push(...q.split(JOIN));
    rest += text.slice(pos, s.at) + " ";
    pos = s.body + (end === -1 ? seg.length : end + 1);
  });
  rest += text.slice(pos);
  return { quotes, rest };
}
function isLocalPath(s) {
  return /^(?:~|\.{1,2})?\/[^\s/]/.test(s);
}
var isUrl = (s) => /^https?:\/\//i.test(s);
function trimBare(v, before) {
  for (let prev = "";prev !== v; ) {
    prev = v;
    v = v.replace(/[.,;:!?|*~]+$/, "");
    if (before === "_")
      v = v.replace(/_+$/, "");
    if (v.endsWith(")") && (v.match(/\(/g)?.length ?? 0) < (v.match(/\)/g)?.length ?? 0))
      v = v.slice(0, -1);
  }
  return v;
}
function sourcesOf(rest) {
  const out = [];
  const add = (v) => {
    if (v !== "" && !out.includes(v))
      out.push(v);
  };
  let left = "";
  let i = 0;
  while (i < rest.length) {
    const j = rest.indexOf("](", i);
    if (j === -1) {
      left += rest.slice(i);
      break;
    }
    let k = j + 2;
    while (rest[k] === " ")
      k++;
    let target = null;
    let m = k;
    if (rest[k] === "<") {
      const e = rest.indexOf(">", k);
      if (e !== -1 && !rest.slice(k, e).includes(`
`)) {
        target = rest.slice(k + 1, e);
        m = e + 1;
      }
    } else {
      let depth = 0;
      for (;m < rest.length; m++) {
        const c = rest[m];
        if (/\s/.test(c))
          break;
        if (c === "(")
          depth++;
        else if (c === ")") {
          if (depth === 0)
            break;
          depth--;
        }
      }
      target = rest.slice(k, m);
    }
    if (target !== null) {
      while (rest[m] === " ")
        m++;
      if (rest[m] === '"') {
        const e = rest.indexOf('"', m + 1);
        if (e !== -1)
          m = e + 1;
        while (rest[m] === " ")
          m++;
      }
      if (rest[m] === ")") {
        if (isUrl(target) || isLocalPath(target))
          add(target);
        left += rest.slice(i, j + 1) + " ";
        i = m + 1;
        continue;
      }
    }
    left += rest.slice(i, j + 2);
    i = j + 2;
  }
  const URL_RE = /https?:\/\/[^\s<>"'\]\[\x60]+/gi;
  for (const u of left.matchAll(URL_RE))
    add(trimBare(u[0], left[u.index - 1] ?? ""));
  const noUrls = left.replace(URL_RE, " ");
  for (const p of noUrls.matchAll(/(^|[\s(\x60*_])((?:~|\.{1,2})?\/[^\s\x60"'\]]+)/g)) {
    const v = trimBare(p[2], p[1]);
    if (isLocalPath(v))
      add(v);
  }
  return out;
}
var OWN = /(?:^|[\s(])own:/i;
function findingIds(lines, fenced, headings) {
  const ids = new Set;
  for (const u of units(lines, fenced, headings)) {
    const m = /^\s*(\d{1,9})[.)](?:\s|$)/.exec(u.text);
    if (u.finding && m)
      ids.add(Number(m[1]));
  }
  return ids;
}
var UNIT_AFTER = String.raw`%|percent\b|[kKmMbBtT]\b|thousand\b|million\b|billion\b|trillion\b|x\b|kg\b|g\b|mg\b|lb\b|GB\b|MB\b|TB\b|ms\b|s\b|h\b|hours?\b|days?\b|weeks?\b|months?\b|years?\b|USD\b|EUR\b|GBP\b|dollars?\b|euros?\b|pounds?\b|per\b|\/`;
var MONTH_WORDS = String.raw`(?:[Jj]an|[Ff]eb|[Mm]ar|[Aa]pr|[Mm]ay|[Jj]un|[Jj]ul|[Aa]ug|[Ss]ep|[Ss]ept|[Oo]ct|[Nn]ov|[Dd]ec)[a-z]*`;
var NOT_NAMES = String.raw`(?:In|By|On|From|Since|Until|As|At|For|Of|To|After|Before|During|And|Or|The|A|An|All|Only|Over|Under|About|Around|Nearly|Almost|Approximately|Roughly|Some|Each|Every|Up|Top|Within|Between|With|Without|Total|Just|Than|Is|Are|Was|Were|Has|Have|Had|Findings?|Key|KF|USD|EUR|GBP|Q[1-4]|H[12]|FY|CY|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December)`;
var NAMED_NUMBERS = new RegExp([
  String.raw`\b(?!\d{1,2}\.\d{1,2}\.(?:19|20)\d{2}\b)v?\d+\.\d+\.\d+(?:[-.+][\w.]+)?\b`,
  String.raw`(?<=\b[A-Z][\p{L}]*[-\s])(?<!\b(?:USD|EUR|GBP)\s)v?\d+\.\d+\b(?!\.\d)(?!\s*(?:${UNIT_AFTER}))`,
  String.raw`(?<=(?:\b(?!${NOT_NAMES}\b)(?:[A-Z][\p{L}\p{N}]*[\p{Lu}\p{N}][\p{L}\p{N}]*)|(?<=[\p{L}\p{N},)]\s)(?!${NOT_NAMES}\b)[A-Z][\p{L}\p{N}]*)\s)\d{1,3}\b(?![.,/]\d|\s*[-–]\s*\d|\s+(?:${MONTH_WORDS})\b)(?!\s*(?:${UNIT_AFTER}))`,
  String.raw`\b(?:ISO(?:\/IEC)?|IEC|EN|RFC|NIST(?:\s+SP)?|SP|SOC|PCI(?:\s+DSS)?|IEEE|ECMA|ANSI|BS|FIPS|CWE|CVE)[\s-]+\d[\d.:-]*(?:\(\w+\))*`,
  String.raw`(?<=\b(?:Regulation|Directive|Decision|Reg\.|Dir\.|No\.?)\s*(?:\((?:EU|EC|EEC|Euratom)\)\s*)?)\d{2,4}\/\d{1,5}(?:\/(?:EU|EC|EEC))?\b`,
  String.raw`\b(?:19|20)\d{2}\/\d{1,5}(?:\/[A-Z]{2,4})?\b`,
  String.raw`\b\d{1,4}(?:\([0-9a-z]{1,4}\))+`,
  String.raw`(?:\b(?:[Aa]rts?|[Aa]rticles?|[Ss]ec|[Ss]ections?|[Pp]aras?|[Pp]aragraphs?|[Rr]ecitals?|[Aa]nnex(?:es)?|[Cc]hapters?|[Cc]lauses?|Rules?|[Tt]ables?|[Ff]ig|[Ff]igures?|[Aa]ppendix|Items?|Parts?|Schedules?|Titles?|Points?)\.?|§+)\s*\(?\d+[A-Za-z]?(?:\.\d+)*(?:\s*\([\w.]+\))*(?:\s*(?:,|and|to|-|–)\s*(?:\d+[A-Za-z]?(?:\.\d+)*(?:\s*\([\w.]+\))*|(?:\([\w.]+\))+))*`
].join("|"), "gu");
var DATE_WORDS = String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4}|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})`;
var SOURCE_LABELS = new RegExp([
  String.raw`(?<=\b(?!(?:In|By|On|From|Since|Until|As|At|For|Of|To|After|Before|During|And|Or|The|A|An|Q[1-4]|H[12]|FY|CY|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December)\b)[A-Z][\p{L}'’-]+(?:\s+et\s+al\.?)?(?:\s+and\s+[A-Z][\p{L}'’-]+)?\s)(?:19|20)\d{2}\b(?![\s-]*(?:%|-\d))(?!\s*(?:${UNIT_AFTER}))`,
  String.raw`\bNo\.\s*\d+`,
  String.raw`(?<=\b(?!(?:In|By|On|From|Since|Until|As|At|For|Of|To|After|Before|During|And|Or|The|A|An)\b)[A-Z][\p{L}\p{N}'’.-]*(?:\s+et\s+al\.?)?\s)\((?:19|20)\d{2}[a-z]?\)`,
  String.raw`\b(?:COM|SWD|C|JOIN)\s*\(\d{4}\)\s*\d+`,
  String.raw`(?<![\p{L}\p{N}])#\d+`,
  String.raw`\blines?\s+\d+(?:\s*(?:-|–|to|and)\s*\d+)?`,
  String.raw`\b[Aa]s\s+of\s+${DATE_WORDS}`,
  String.raw`\b(?:[Ll]ast\s+)?(?:[Uu]pdated|[Dd]ated|[Pp]ublished|[Mm]odified)(?:\s+on)?:?\s+${DATE_WORDS}`,
  String.raw`\(\s*${DATE_WORDS}\s*\)`,
  String.raw`\b[Cc]onsolidated(?:\s+(?:text|version))?(?:\s+(?:of|as\s+of|dated|at))?\s+${DATE_WORDS}`,
  String.raw`(?<=\b(?!(?:in|by|on|from|since|until|as|at|for|of|to|after|before|during|and|or|the|a|an)\b)\p{Ll}[\p{L}'’-]*\s)\((?:19|20)\d{2}[a-z]?\)`
].join("|"), "gu");
function authored(rest) {
  return rest.replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, " ").replace(/https?:\/\/\S+/gi, " ");
}
var REF_START = /(?<![\p{L}\p{N}])(?:\(|(?:see|cf\.?)\s+(?=#?\d)|(?=(?:key\s+(?:findings?|claims?)|findings?|KF)\s*#?\d))/giu;
function namesFindings(r, ids) {
  return r !== null && r !== "malformed" && !r.refs.gap && (r.refs.numbers.size > 0 || r.refs.ranges.length > 0) && allIn(r.refs, ids);
}
function withoutRefs(text, ids) {
  let out = "";
  let from = 0;
  REF_START.lastIndex = 0;
  for (let m = REF_START.exec(text);m !== null; m = REF_START.exec(text)) {
    if (m.index < from)
      continue;
    let end = -1;
    if (m[0] === "(") {
      const close = text.indexOf(")", m.index);
      const inner = close === -1 ? "" : text.slice(m.index + 1, close).replace(/^\s*(?:see|cf\.?)\s+/i, "");
      const r = close === -1 ? null : parseAnswer(inner);
      if (namesFindings(r, ids) && inner.slice(r.end).trim() === "")
        end = close + 1;
    } else {
      const at = m.index + m[0].length;
      const r = parseRefs(text.slice(at), true);
      if (namesFindings(r, ids))
        end = at + r.end;
    }
    if (end === -1) {
      if (m[0] === "")
        REF_START.lastIndex++;
      continue;
    }
    out += text.slice(from, m.index) + " ";
    from = end;
    REF_START.lastIndex = end;
  }
  return out + text.slice(from);
}
var RENDERED = /\b(?:renders?|rendered|rendering|prints?|printed|shows?|showed|shown|displays?|displayed|reads?|spells?|spelled|writes?|wrote|written)\b[^."“\n]{0,40}?["“][^"”\n]{1,40}["”]/gu;
var ON_DATE = new RegExp(String.raw`\b[Oo]n\s+(${DATE_WORDS})`, "gu");
function claimText(rest, ids, today) {
  const plain = rest.replace(ON_DATE, (m, d) => today !== null && extractNumbers(d).some((t) => t.key === "d:" + today) ? " " : m).replace(/^\s*(?:[-*+]|\d{1,9}[.)])\s/, " ").replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, " ").replace(/https?:\/\/\S+/gi, " ");
  return withoutRefs(plain, ids).replace(NAMED_NUMBERS, " ").replace(RENDERED, " ").replace(/\barXiv:?\s*\d{4}\.\d{4,5}(?:v\d+)?\b|\b10\.\d{4,9}\/\S+/gi, " ").replace(SOURCE_LABELS, " ").replace(/(^|[\s(`])(?:~|\.{1,2})?\/[^\s`)]+/g, "$1 ").replace(/\b(?:read|accessed|retrieved|fetched|checked)(?: on)?:?\s+(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?\s*(?:UTC|Z)?)?/gi, " ");
}
function checkQuotes(lines, fenced, headings, lookup, today = null, mask = (s) => s) {
  const cut = (s, n) => cutText(mask(s), n);
  const items = [];
  let found = 0;
  let total = 0;
  const pages = new Map;
  const saved = (src) => {
    if (!pages.has(src)) {
      const t = lookup(src);
      pages.set(src, typeof t === "string" ? normalise(t) : t);
    }
    return pages.get(src);
  };
  const page = (src) => {
    const t = saved(src);
    return typeof t === "string" ? t : null;
  };
  const why = (src) => {
    const t = saved(src);
    if (t !== null && typeof t === "object")
      return src + ": " + t.refused;
    return isUrl(src) ? "no saved copy of " + src + ": web fetch " + src : "file not found: " + src;
  };
  const all = units(lines, fenced, headings);
  const ids = findingIds(lines, fenced, headings);
  for (const s of new Set(all.flatMap((u) => u.section === null ? [] : [u.section]))) {
    const inSec = all.filter((u) => u.section === s);
    if (!inSec.some((u) => u.finding) && !inSec.some((u) => {
      const x = extractQuotes(u.text);
      return x.quotes.length > 0 || OWN.test(authored(x.rest));
    })) {
      items.push({ kind: "findings-no-quote", line: s + 1, text: "Key Findings carries no quote: give each finding its source and a quote, or mark it own:" });
    }
  }
  for (const u of all) {
    const { quotes, rest } = extractQuotes(u.text);
    const line = u.start + 1;
    const first = u.text.split(`
`)[0];
    if (u.finding && quotes.length === 0 && !OWN.test(authored(rest))) {
      items.push({ kind: "finding-no-quote", line, text: cut("finding without a quote or own: " + first) });
    }
    if (quotes.length === 0)
      continue;
    if (u.finding && !OWN.test(authored(rest))) {
      const missing = numbersNotInQuotes(claimText(rest, ids, today), quotes, authored(rest));
      if (missing.length > 0)
        items.push({ kind: "number-not-in-quote", line, text: cut("finding states " + missing.join(", ") + " but its quote does not: quote the sentence that holds each, or mark the finding own: with its inputs") });
    }
    const sources = sourcesOf(rest);
    for (const q of quotes) {
      total++;
      const qs = '"' + cut(q, 80) + '"';
      if (sources.length === 0) {
        items.push({ kind: "quote-no-source", line, text: "quote without a source in its item: " + qs });
        continue;
      }
      if (tooShort(q)) {
        items.push({ kind: "quote-too-short", line, text: "quote too short to check: " + qs + "; copy the sentence from the page, at least two words" });
        continue;
      }
      const saved = sources.filter((s) => page(s) !== null);
      const missing = sources.filter((s) => page(s) === null);
      if (saved.some((s) => quoteIn(page(s), q))) {
        found++;
        continue;
      }
      const fix = missing.map(why).join("; ");
      if (saved.length === 0)
        items.push({ kind: "quote-no-copy", line, text: cut(fix + " (for the quote " + qs + ")") });
      else
        items.push({ kind: "quote-not-found", line, text: cut("quote not in the saved copy of " + saved.join(", ") + ": " + qs + (fix ? "; " + fix : "")) });
    }
  }
  return { items, found, total };
}
var QUOTE_NUDGE = 'For a quote the saved page does not hold: open the saved copy (web fetch <url> --grep "<two or three words of it>"), copy the sentence as the page has it, and correct the finding to what the page says. For a source with no saved copy: fetch it, then check again. A finding that is your own arithmetic or inference is marked own: with the inputs, not quoted. A number or date a finding states stands in its quote; one computed or taken from elsewhere makes the finding own: with its inputs.';

// src/web/check.ts
var NO_PAGES = () => null;
var QUOTE_MAX2 = 300;
var PARTICIPLE_B = "opened|read|fetched|searched|extracted|tried|taken|checked|attempted|run|done";
var BASE_B = "open|read|fetch|search|extract|try|take|check|attempt|run|do";
var PARTICIPLE_C = "opened|read|fetched|extracted|checked|searched";
var BASE_C = "open|read|fetch|extract|check|search";
function notTaken(participles, bases) {
  return new RegExp(String.raw`(?:(?<!\b(?:can|could)\s+)\bnot|(?<!\b(?:ca|could))n't)\s+(?:(?:yet|been|be)\s+){0,2}(?:${participles})\b|\b(?:did|do|does)(?:\s+not|n't)\s+(?:${bases})\b`, "i");
}
var ROUTE_NOT_TAKEN = notTaken(PARTICIPLE_B, BASE_B);
var FIRST_ROUTE_NOT_TAKEN = notTaken("run|tried|attempted|done|taken", "run|try|attempt|do|take");
var PAGE_NOT_READ = notTaken(PARTICIPLE_C, BASE_C);
var EMPTY_CELL = /^(?:|-+|—+|–+|none|n\/a)$/i;
function cutText2(s) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > QUOTE_MAX2 ? one.slice(0, QUOTE_MAX2 - 1) + "…" : one;
}
function cellValue(c) {
  let v = c.trim();
  for (let prev = "";prev !== v; ) {
    prev = v;
    v = v.replace(/^[*_`]+|[*_`]+$/g, "").replace(/\.$/, "").trim();
  }
  return v;
}
function headKey(c) {
  return cellValue(c).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|"))
    s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|"))
    s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim());
}
var SEPARATOR = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
function fencedLines(lines) {
  const out = new Set;
  let open = null;
  lines.forEach((l, i) => {
    const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(l);
    if (open === null) {
      if (f && !(f[1][0] === "`" && f[2].includes("`"))) {
        open = { ch: f[1][0], len: f[1].length };
        out.add(i);
      }
      return;
    }
    out.add(i);
    if (f && f[1][0] === open.ch && f[1].length >= open.len && f[2].trim() === "")
      open = null;
  });
  return out;
}
function atx(l) {
  const m = /^ {0,3}(#{1,6})(?:[ \t]|$)/.exec(l);
  if (!m)
    return null;
  let t = l.slice(m[0].length).trim();
  let j = t.length;
  while (j > 0 && t[j - 1] === "#")
    j--;
  if (j < t.length && (j === 0 || t[j - 1] === " " || t[j - 1] === "\t"))
    t = t.slice(0, j).trim();
  return { level: m[1].length, title: t };
}
function normTitle(t) {
  return t.replace(/[*_]/g, "").trim().replace(/^\d{1,9}[.)]\s*/, "");
}
function headings(lines, fenced) {
  const out = [];
  lines.forEach((l, i) => {
    if (fenced.has(i))
      return;
    const h = atx(l);
    if (h)
      out.push({ line: i, level: h.level, title: normTitle(h.title) });
  });
  return out;
}
function body(lines, fenced, hs, k) {
  const h = hs[k];
  const end = hs.slice(k + 1).find((n) => n.level <= h.level)?.line ?? lines.length;
  const out = [];
  for (let i = h.line + 1;i < end; i++)
    if (!fenced.has(i))
      out.push({ i, text: lines[i] });
  return out;
}
function tables(b) {
  const out = [];
  let cur = null;
  let prev = -2;
  for (const x of b) {
    const isRow = x.text.trim().startsWith("|");
    if (isRow && cur !== null && x.i === prev + 1)
      cur.push(x);
    else if (isRow)
      out.push(cur = [x]);
    else
      cur = null;
    prev = x.i;
  }
  return out;
}
var GAP_PASS = /^gap pass\b/i;
var BRIEF_CHECK = /^brief check/i;
var TASK = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\[([ xX])\](?:\s|$)/;
var GAPS = /^gaps/i;
var ANSWER_START = /^(?:\(|gaps?(?![\p{L}])|(?:(?:key\s+)?(?:findings?|claims?)|KF)\s*#?\d|#\d)/iu;
function tickRefs(text) {
  const after = text.replace(TASK, "").replace(/[*_`]/g, "").trim();
  let colon = -1;
  let depth = 0;
  for (let i = 0;i < after.length; i++) {
    const c = after[i];
    if (c === "(")
      depth++;
    else if (c === ")")
      depth = Math.max(0, depth - 1);
    else if (c === ":" && depth === 0 && (i + 1 === after.length || /\s/.test(after[i + 1])))
      colon = i;
  }
  const label = colon === -1 ? "" : after.slice(0, colon).trim();
  const lead = colon === -1 ? 0 : colon + 1;
  const region = after.slice(lead).replace(/^\s+/, "");
  const none = { numbers: [], ranges: [], gap: false, answer: null, item: colon === -1 ? after : label };
  for (let i = 0;i < region.length; i++) {
    if (i > 0 && !/[\s(]/.test(region[i - 1]) && region[i] !== "(")
      continue;
    const before = region.slice(0, i);
    const dashed = /[—–→=-]\s*$/.test(before);
    const atStart = i === 0 && (colon !== -1 || ANSWER_START.test(region) || /^#?\d/.test(region));
    if (!atStart && !dashed && !ANSWER_START.test(region.slice(i)))
      continue;
    const r = parseAnswer(region.slice(i));
    if (r === "malformed")
      return none;
    if (r) {
      const words = [label, before.replace(/[—–→=-]\s*$/, "").trim()].filter((x) => x !== "").join(" ");
      return { numbers: [...r.refs.numbers].sort((x, y) => x - y), ranges: r.refs.ranges, gap: r.refs.gap, answer: region.slice(i, i + r.end).trim(), item: words };
    }
    if (i === 0 && colon !== -1 && /^#?\d/.test(region))
      return none;
  }
  return none;
}
function unknownIds(refs, ids) {
  const out = refs.numbers.filter((n) => !ids.has(n));
  for (const [lo, hi] of refs.ranges) {
    for (let n = lo;n <= hi && out.length < 5; n++)
      if (!ids.has(n) && !out.includes(n))
        out.push(n);
  }
  return out.slice(0, 5);
}
var STOP = new Set(["the", "and", "for", "with", "from", "gap", "gaps", "not", "any", "are", "was", "its", "this", "that", "per", "all", "each", "what", "which", "how", "does", "did", "has", "have", "into", "over", "under"]);
function words(s) {
  return new Set((s.toLowerCase().match(/\p{L}+/gu) ?? []).filter((w) => w.length >= 3 && !STOP.has(w)));
}
function labelKey(s) {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}
var DELIVERABLE = /(?<![\p{L}\p{N}._-])((?:[\p{L}\p{N}]+[-.])?)D(\d{1,4})(?![\p{L}\p{N}])/u;
function deliverableId(s) {
  const m = DELIVERABLE.exec(s);
  return m ? m[1].toLowerCase().replace(/\.$/, "-") + "D" + Number(m[2]) : null;
}
function gapRowMatches(item, rows) {
  const d = deliverableId(item);
  if (d !== null)
    return rows.some((r) => deliverableId(r) === d);
  const key = labelKey(item);
  if (key !== "" && rows.some((r) => labelKey(r) === key))
    return true;
  const mine = words(item);
  return rows.some((r) => [...words(r)].some((w) => mine.has(w)));
}
function checkReport(report, lookup = NO_PAGES, opts = {}) {
  const mask = opts.mask ?? ((s) => s);
  const cut = (s) => cutText2(mask(s));
  const lines = report.split(/\r?\n/);
  const fenced = fencedLines(lines);
  const hs = headings(lines, fenced);
  const open = [];
  let rows = 0;
  let ticked = 0;
  let total = 0;
  const briefIdx = hs.flatMap((h, k) => BRIEF_CHECK.test(h.title) ? [k] : []);
  const headMap = new Map(hs.map((h) => [h.line, { level: h.level, title: h.title }]));
  const findingNumbers = findingIds(lines, fenced, headMap);
  const rowItems = [];
  const rowOpen = [];
  for (const k of hs.flatMap((h, k) => GAP_PASS.test(h.title) ? [k] : [])) {
    for (const table of tables(body(lines, fenced, hs, k))) {
      const header = splitRow(table[0].text).map(headKey);
      const pick = (p) => {
        const exact = header.indexOf(p);
        return exact !== -1 ? exact : header.findIndex((c) => c.includes(p));
      };
      const col = pick("second route");
      const firstCol = pick("first route");
      for (const x of table.slice(1)) {
        if (SEPARATOR.test(x.text))
          continue;
        const cells = splitRow(x.text);
        if (/^none$/i.test(cellValue(cells[0] ?? "")))
          continue;
        rows++;
        rowItems.push(cellValue(cells[0] ?? ""));
        const cell = cellValue(cells[col === -1 ? 2 : col] ?? "");
        const first = cellValue(cells[firstCol === -1 ? 1 : firstCol] ?? "");
        if (EMPTY_CELL.test(cell) || ROUTE_NOT_TAKEN.test(cell) || FIRST_ROUTE_NOT_TAKEN.test(first) || firstCol !== -1 && EMPTY_CELL.test(first))
          rowOpen.push({ kind: "row", line: x.i + 1, text: cut(x.text) });
      }
    }
  }
  if (briefIdx.length === 0) {
    open.push({ kind: "no-brief-check", line: null, text: "no Brief check section: add one unticked line for each thing the brief asks for" });
  }
  const briefTasks = briefIdx.map((k) => body(lines, fenced, hs, k).flatMap((x) => {
    const m = TASK.exec(x.text);
    return m ? [{ ...x, ticked: m[1] !== " " }] : [];
  }));
  const idLines = new Map;
  for (const t of briefTasks.flat()) {
    const d = deliverableId(t.text.replace(TASK, ""));
    if (d !== null)
      idLines.set(d, (idLines.get(d) ?? 0) + 1);
  }
  briefIdx.forEach((k, n) => {
    const tasks = briefTasks[n];
    ticked += tasks.filter((t) => t.ticked).length;
    total += tasks.length;
    if (tasks.length === 0) {
      open.push({ kind: "brief-empty", line: hs[k].line + 1, text: cut(`${lines[hs[k].line]} lists nothing: add one unticked line for each thing the brief asks for`) });
    }
    for (const t of tasks) {
      if (!t.ticked) {
        open.push({ kind: "brief-unticked", line: t.i + 1, text: cut(t.text) });
        continue;
      }
      const refs = tickRefs(t.text);
      if (refs.numbers.length === 0 && refs.ranges.length === 0 && !refs.gap) {
        open.push({ kind: "brief-unlinked", line: t.i + 1, text: cut(t.text + "  ← end the line with the finding that answers it, as : (3) or : (1-3, 5), or : gap") });
        continue;
      }
      const unknown = unknownIds(refs, findingNumbers);
      if (unknown.length > 0)
        open.push({ kind: "brief-unlinked", line: t.i + 1, text: cut(t.text + (findingNumbers.size === 0 ? "  ← the report has no numbered finding: number the Key Findings items 1., 2., ..." : "  ← no finding numbered " + unknown.join(", "))) });
      if (refs.gap) {
        const d = deliverableId(refs.item);
        if (d !== null && (idLines.get(d) ?? 0) > 1)
          open.push({ kind: "gap-no-row", line: t.i + 1, text: cut(t.text + "  ← " + d + " is on " + idLines.get(d) + " Brief check lines, so no Gap pass row can tell them apart: give each brief's deliverables their own IDs (B1-D1, B2-D1) in ticks and rows") });
        else if (!gapRowMatches(refs.item, rowItems))
          open.push({ kind: "gap-no-row", line: t.i + 1, text: cut(t.text + "  ← ticked as gap, but no Gap pass row names it: add the row with both routes and what each returned") });
      }
    }
  });
  open.push(...rowOpen);
  hs.forEach((h, k) => {
    if (!GAPS.test(h.title))
      return;
    for (const x of body(lines, fenced, hs, k)) {
      if (PAGE_NOT_READ.test(x.text))
        open.push({ kind: "gaps-line", line: x.i + 1, text: cut(x.text) });
    }
  });
  const q = checkQuotes(lines, fenced, headMap, lookup, opts.today ?? null, mask);
  open.push(...q.items);
  open.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { open, brief: briefIdx.length === 0 ? null : { ticked, total }, rows, quotes: { found: q.found, total: q.total } };
}
var CHECK_NUDGE = 'Each line above is work this run can still do. Take each by a route not used yet for it: the primary page, the saved copy (web fetch <url> --grep "<words>"), a second search, or a browser read (web fetch <url> --wait 6000). When a route answers the item, put the finding in the report and tick its Brief check line. When the second route fails too, add a row under Gap pass that names both routes and what each returned, and tick the line as a gap. Then run web check again: the report is done when it prints open=0.';
var QUOTE_KINDS = new Set(["finding-no-quote", "findings-no-quote", "quote-no-source", "quote-too-short", "quote-no-copy", "quote-not-found", "number-not-in-quote"]);
function closingText(items) {
  const blocks = [];
  if (items.some((o) => !QUOTE_KINDS.has(o.kind)))
    blocks.push(CHECK_NUDGE);
  if (items.some((o) => QUOTE_KINDS.has(o.kind)))
    blocks.push(QUOTE_NUDGE);
  return blocks.length === 0 ? null : blocks.join(`
`);
}
function renderCheck(file, r) {
  const lines = [`# web check file=${file} open=${r.open.length} brief=${r.brief === null ? "none" : `${r.brief.ticked}/${r.brief.total}`} quotes=${r.quotes.found}/${r.quotes.total} rows=${r.rows}`];
  for (const o of r.open)
    lines.push(o.line === null ? `- ${o.text}` : `- line ${o.line}: ${o.text}`);
  return lines.join(`
`);
}

// src/web/fetch.ts
import { createHash as createHash3, randomBytes } from "node:crypto";
import { chmodSync, closeSync as closeSync2, fstatSync, linkSync, lstatSync, mkdirSync as mkdirSync2, openSync as openSync2, readdirSync as readdirSync2, readFileSync as readFileSync3, readSync, renameSync, statSync as statSync2, unlinkSync as unlinkSync2, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { basename, join as join5 } from "node:path";

// node_modules/xstate/dist/xstate.development.cjs.mjs
var import_xstate_development_cjs = __toESM(require_xstate_development_cjs(), 1);

// src/web/fetch-machine.ts
function providerOf(ctx, route) {
  if (Object.hasOwn(ctx.services, route))
    return ctx.services[route];
  if (route === "exa")
    return "exa";
  if (route === "firecrawl" || route === "firecrawl-stealth")
    return "firecrawl";
  return null;
}
function isStealth(route) {
  return route.endsWith("-stealth");
}
function nextRouteIndex(ctx) {
  for (let i = ctx.index + 1;i < ctx.routes.length; i++) {
    const route = ctx.routes[i];
    if (isStealth(route) && !ctx.anyBlocked)
      continue;
    const paid = providerOf(ctx, route);
    if (paid !== null && ctx.paidTimedOut.includes(paid))
      continue;
    return i;
  }
  return -1;
}
var fetchMachine = import_xstate_development_cjs.setup({
  types: {
    context: {},
    input: {},
    events: {},
    output: {}
  },
  guards: {
    hasNextRoute: ({ context }) => nextRouteIndex(context) !== -1,
    anyBlocked: ({ context }) => context.anyBlocked,
    isOk: ({ event }) => event.type === "OUTCOME" && event.outcome === "ok",
    isMissing: ({ event }) => event.type === "OUTCOME" && event.outcome === "missing"
  },
  actions: {
    advance: import_xstate_development_cjs.assign(({ context }) => {
      const index = nextRouteIndex(context);
      return { index, current: context.routes[index] ?? null };
    }),
    recordDeadline: import_xstate_development_cjs.assign(({ context }) => ({
      tried: [...context.tried, { route: context.current, outcome: "failed", detail: "timeout" }]
    })),
    record: import_xstate_development_cjs.assign(({ context, event }) => {
      if (event.type !== "OUTCOME")
        throw new Error(`fetchMachine: record got ${event.type}`);
      const route = context.current;
      const paid = providerOf(context, route);
      return {
        tried: [...context.tried, { route, outcome: event.outcome, detail: event.detail }],
        anyBlocked: context.anyBlocked || event.outcome === "blocked",
        paidTimedOut: (event.timedOut || /^provider-http(401|402|429)$/.test(event.detail)) && paid !== null && !context.paidTimedOut.includes(paid) ? [...context.paidTimedOut, paid] : context.paidTimedOut
      };
    }),
    clearCurrent: import_xstate_development_cjs.assign({ current: null }),
    end: import_xstate_development_cjs.assign((_, params) => ({ status: params.status }))
  }
}).createMachine({
  id: "fetchRoutes",
  initial: "choosing",
  context: ({ input }) => ({
    routes: input.routes,
    index: -1,
    current: null,
    tried: [],
    anyBlocked: false,
    paidTimedOut: [],
    services: input.services ?? {},
    status: null
  }),
  states: {
    choosing: {
      always: [
        { guard: "hasNextRoute", target: "trying", actions: "advance" },
        { guard: "anyBlocked", target: "blocked" },
        { target: "failed" }
      ]
    },
    trying: {
      on: {
        OUTCOME: [
          { guard: "isOk", target: "ok", actions: "record" },
          { guard: "isMissing", target: "missing", actions: "record" },
          { target: "choosing", actions: ["record", "clearCurrent"] }
        ],
        DEADLINE: { target: "outOfTime", actions: ["recordDeadline", "clearCurrent"] },
        EXPIRED: { target: "outOfTime", actions: "clearCurrent" }
      }
    },
    outOfTime: {
      always: [{ guard: "anyBlocked", target: "blocked" }, { target: "failed" }]
    },
    ok: { type: "final", entry: { type: "end", params: { status: "ok" } } },
    missing: { type: "final", entry: { type: "end", params: { status: "missing" } } },
    blocked: { type: "final", entry: { type: "end", params: { status: "blocked" } } },
    failed: { type: "final", entry: { type: "end", params: { status: "failed" } } }
  },
  output: ({ context }) => {
    if (context.status === null)
      throw new Error("fetchMachine: output read before a final state");
    return {
      status: context.status,
      tried: context.tried,
      via: context.status === "ok" ? context.current : null
    };
  }
});

// src/web/keys.ts
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, unlinkSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { isAbsolute as isAbsolute2, join as join2 } from "node:path";
function nonEmptyAbs(v) {
  return v !== undefined && v.trim() !== "" && isAbsolute2(v) ? v : null;
}
function tempBase(env) {
  const sys = tmpdir();
  return nonEmptyAbs(env.TMPDIR) ?? nonEmptyAbs(env.TEMP) ?? nonEmptyAbs(env.TMP) ?? (isAbsolute2(sys) ? sys : null);
}
function userTag() {
  try {
    const u = userInfo();
    return String(u.uid >= 0 ? u.uid : u.username).replace(/[^a-z0-9._-]/gi, "_");
  } catch {
    return "user";
  }
}
function stateDir(env) {
  if (env.WEB_STATE_DIR && env.WEB_STATE_DIR.trim() !== "")
    return env.WEB_STATE_DIR;
  const base = tempBase(env);
  return base === null ? null : join2(base, `research-skill-state-${userTag()}`);
}
function providerFolder(provider) {
  const safe = provider.toLowerCase().replace(/[^a-z0-9._-]/g, "_");
  return `${safe}-${createHash("sha1").update(provider).digest("hex").slice(0, 8)}`;
}
function keyOrder(start, n) {
  if (n <= 0)
    return [];
  const s = (start % n + n) % n;
  return Array.from({ length: n }, (_, i) => (s + i) % n);
}
var BLOCK = 1000;
var TRIES_PER_ROUND = 16;
var TURN_ROUNDS = 32;
function topOf(names) {
  let top = -1;
  for (const n of names) {
    const m = /^(\d+)\.turn$/.exec(n);
    if (m)
      top = Math.max(top, Number(m[1]));
    const r = /^retired-(\d+)$/.exec(n);
    if (r)
      top = Math.max(top, (Number(r[1]) + 1) * BLOCK - 1);
  }
  return top;
}
function takeTurn(dir, provider, opts = {}) {
  const folder = join2(dir, providerFolder(provider));
  try {
    mkdirSync(folder, { recursive: true, mode: 448 });
  } catch (e) {
    if (e.code !== "EEXIST")
      return null;
  }
  for (let round = 0;round < TURN_ROUNDS; round++) {
    let top;
    if (round === 0 && opts.listTop)
      top = opts.listTop();
    else {
      try {
        top = topOf(readdirSync(folder));
      } catch {
        return null;
      }
    }
    for (let i = 1;i <= TRIES_PER_ROUND; i++) {
      const n = top + i;
      try {
        closeSync(openSync(join2(folder, `${n}.turn`), "wx", 384));
      } catch (e) {
        if (e.code === "EEXIST")
          continue;
        return null;
      }
      if (existsSync(join2(folder, `retired-${Math.floor(n / BLOCK)}`))) {
        try {
          unlinkSync(join2(folder, `${n}.turn`));
        } catch {}
        break;
      }
      if (n % BLOCK === 0 && n >= 2 * BLOCK)
        retire(folder, n / BLOCK - 2);
      return n;
    }
  }
  return null;
}
function retire(folder, block) {
  try {
    closeSync(openSync(join2(folder, `retired-${block}`), "wx", 384));
  } catch {
    return;
  }
  let names = [];
  try {
    names = readdirSync(folder);
  } catch {
    return;
  }
  for (const name of names) {
    const m = /^(\d+)\.turn$/.exec(name);
    if (m && Math.floor(Number(m[1]) / BLOCK) === block) {
      try {
        unlinkSync(join2(folder, name));
      } catch {}
    }
  }
}
var MAX_RETRY_WAIT_MS = 30000;
function retryWaitMs(retryAfter, defaultSeconds, now) {
  let ms = defaultSeconds * 1000;
  if (retryAfter !== null && retryAfter.trim() !== "") {
    const t = retryAfter.trim();
    if (/^\d+(\.\d+)?$/.test(t))
      ms = Number(t) * 1000;
    else {
      const d = Date.parse(t);
      if (!Number.isNaN(d))
        ms = Math.max(0, d - now);
    }
  }
  if (!Number.isFinite(ms) || ms < 0)
    return 0;
  return ms > MAX_RETRY_WAIT_MS ? 0 : Math.round(ms);
}
var DEFAULT_RETRY_SECONDS = {
  arxiv: 3
};

// src/web/judge.ts
var CHALLENGE_MARKERS = ["just a moment", "cf-chl", "enable javascript and cookies", "access denied", "captcha"];
var MIN_PAGE_CHARS = 500;
var CHALLENGE_MAX_CHARS = 3000;
var CHALLENGE_TITLES = [/^just a moment\.\.\.?(\s*\|.*)?$/, /^attention required!?\s*\|\s*cloudflare$/, /^verify(ing)? you are human\.?$/];
function isChallenge(text, title = "") {
  const firstLine = (text.split(`
`).find((l) => l.trim() !== "") ?? "").trim().slice(0, 200).toLowerCase();
  if ([title.trim().toLowerCase(), firstLine].some((h) => CHALLENGE_TITLES.some((re) => re.test(h))))
    return true;
  if (text.length >= CHALLENGE_MAX_CHARS)
    return false;
  const lower = text.toLowerCase();
  return CHALLENGE_MARKERS.some((m) => lower.includes(m));
}
function judge(answer, minChars) {
  if (answer.kind === "timeout")
    return { outcome: "failed", detail: "timeout", timedOut: true };
  if (answer.kind === "error")
    return { outcome: "failed", detail: answer.detail, timedOut: false };
  const { status, text } = answer;
  const code = String(status);
  if (status === 404 || status === 410)
    return { outcome: "missing", detail: code, timedOut: false };
  if (status === 401 || status === 403 || status === 429)
    return { outcome: "blocked", detail: code, timedOut: false };
  if (status === 402 || status >= 500)
    return { outcome: "failed", detail: code, timedOut: false };
  if (status >= 200 && status < 300) {
    if (isChallenge(text, answer.title))
      return { outcome: "blocked", detail: "challenge", timedOut: false };
    if (text.trim().length < minChars)
      return { outcome: "blocked", detail: "short", timedOut: false };
    return { outcome: "ok", detail: "ok", timedOut: false };
  }
  return { outcome: "failed", detail: code, timedOut: false };
}

// src/web/providers.ts
import { existsSync as existsSync2, mkdtempSync, readFileSync as readFileSync2, rmSync } from "node:fs";
import { createHash as createHash2 } from "node:crypto";
import { join as join4 } from "node:path";

// src/web/call-machine.ts
var authRefused = (s) => s === 401 || s === 402;
var callMachine = import_xstate_development_cjs.setup({
  types: { context: {}, input: {}, events: {}, output: {} },
  guards: {
    nextKey: ({ context, event }) => event.type === "RESULT" && authRefused(event.status) && context.pos + 1 < context.order.length,
    rateLimited: ({ event }) => event.type === "RESULT" && event.status === 429
  },
  actions: {
    record: import_xstate_development_cjs.assign(({ context }) => ({ tried: [...context.tried, context.order[context.pos]] })),
    advance: import_xstate_development_cjs.assign(({ context }) => ({ pos: context.pos + 1 })),
    setWait: import_xstate_development_cjs.assign(({ context, event }) => event.type === "RESULT" ? { kind: "rateLimited", waitMs: retryWaitMs(event.retryAfter, context.retryDefaultS, event.now) } : {}),
    markTimedOut: import_xstate_development_cjs.assign(() => ({ timedOut: true }))
  }
}).createMachine({
  id: "call",
  context: ({ input }) => ({ kind: "done", order: keyOrder(input.start, Math.max(1, input.keyCount)), pos: 0, tried: [], retryDefaultS: input.retryDefaultS, waitMs: 0, timedOut: false }),
  initial: "attempting",
  states: {
    attempting: {
      on: {
        RESULT: [
          { guard: "rateLimited", target: "rateLimited", actions: ["record", "setWait"] },
          { guard: "nextKey", target: "attempting", reenter: true, actions: ["record", "advance"] },
          { target: "done", actions: "record" }
        ],
        OUT_OF_TIME: { target: "done", actions: "markTimedOut" }
      }
    },
    rateLimited: { type: "final" },
    done: { type: "final" }
  },
  output: ({ context }) => ({
    kind: context.kind,
    waitMs: context.waitMs,
    tried: context.tried,
    timedOut: context.timedOut
  })
});
function currentKey(ctx) {
  return ctx.order[ctx.pos];
}

// src/web/settings.ts
import { readFileSync } from "node:fs";
import { join as join3 } from "node:path";
var PROVIDER_TYPES = [
  "exa",
  "tinyfish",
  "firecrawl",
  "monid",
  "monid-tinyfish",
  "scrapling",
  "browser",
  "bird",
  "browse-x",
  "semanticscholar",
  "openalex",
  "arxiv",
  "alphaxiv",
  "crossref",
  "command"
];
var KEYED_TYPES = ["exa", "tinyfish", "firecrawl", "semanticscholar"];
var MIN_KEY_CHARS = 8;
var CAN = {
  exa: { search: true, fetch: true },
  tinyfish: { search: true, fetch: true },
  firecrawl: { search: true, fetch: true },
  monid: { search: true, fetch: true },
  "monid-tinyfish": { search: false, fetch: true },
  scrapling: { search: false, fetch: true },
  browser: { search: false, fetch: true },
  bird: { search: true, fetch: true },
  "browse-x": { search: true, fetch: true },
  semanticscholar: { search: true, fetch: false },
  openalex: { search: true, fetch: false },
  arxiv: { search: true, fetch: false },
  alphaxiv: { search: false, fetch: true },
  crossref: { search: false, fetch: false },
  command: { search: true, fetch: true }
};
var KINDS = ["papers", "x", "pdf"];
var KIND_JOBS = { papers: ["search", "fetch"], x: ["search", "fetch"], pdf: ["fetch"] };
var ARGV_JOBS = { command: ["search", "fetch"], scrapling: ["fetch"] };
var NAME_PATTERN = "^[A-Za-z0-9][A-Za-z0-9._-]*$";
var MAX_RETRY_AFTER_DEFAULT = 30;
var SETTINGS_VERSION = 1;
var SINGLE_TYPES = ["crossref"];
var RATE_TYPES = ["exa", "tinyfish", "firecrawl", "monid", "monid-tinyfish", "bird", "browse-x", "semanticscholar", "openalex", "arxiv", "crossref"];
var DEFAULT_PROFILE = {
  search: ["exa", "monid", "tinyfish"],
  fetch: ["tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"],
  kinds: {
    papers: { search: ["openalex", "arxiv", "semanticscholar", "exa"], fetch: ["alphaxiv", "tinyfish", "scrapling", "firecrawl", "exa", "monid", "browser"] },
    x: { search: ["bird", "browse-x"], fetch: ["bird", "browse-x", "tinyfish", "scrapling", "monid"] },
    pdf: { fetch: ["tinyfish", "exa", "firecrawl", "monid"] }
  }
};
function entry(type, keys = []) {
  return { type, keys, search: null, fetch: null, enabled: true, retryAfterDefault: null };
}
function defaultProviders() {
  return {
    exa: entry("exa", ["$EXA_API_KEY"]),
    tinyfish: entry("tinyfish", ["$TINYFISH_API_KEY"]),
    firecrawl: entry("firecrawl", ["$FIRECRAWL_API_KEY"]),
    monid: entry("monid"),
    "monid-tinyfish": entry("monid-tinyfish"),
    scrapling: entry("scrapling"),
    browser: entry("browser"),
    bird: entry("bird"),
    "browse-x": entry("browse-x"),
    semanticscholar: entry("semanticscholar", ["$SEMANTIC_SCHOLAR_API_KEY"]),
    openalex: entry("openalex"),
    arxiv: entry("arxiv"),
    alphaxiv: entry("alphaxiv"),
    crossref: entry("crossref")
  };
}
function defaultSettings() {
  return { providers: defaultProviders(), profiles: { research: structuredClone(DEFAULT_PROFILE) }, defaultProfile: "research" };
}

class SettingsError extends Error {
}
var RESERVED = ["plain", "plain-html", "firecrawl-stealth", "cache"];
function settingsPath(env, platform = process.platform) {
  if (env.RESEARCH_SKILL_SETTINGS)
    return env.RESEARCH_SKILL_SETTINGS;
  if (platform === "win32" && env.APPDATA)
    return join3(env.APPDATA, "research-skill", "settings.json");
  if (env.XDG_CONFIG_HOME)
    return join3(env.XDG_CONFIG_HOME, "research-skill", "settings.json");
  if (env.HOME)
    return join3(env.HOME, ".config", "research-skill", "settings.json");
  return null;
}
function isObj(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function strList(v, field) {
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || x.length === 0)) {
    throw new SettingsError(`settings: ${field} must be a list of non-empty strings`);
  }
  return v;
}
function onlyKeys(o, allowed, field) {
  for (const k of Object.keys(o)) {
    if (!allowed.includes(k))
      throw new SettingsError(`settings: ${field}.${shown(k)} is not a known field (known: ${allowed.join(", ")})`);
  }
}
function parseSettings(raw) {
  if (!isObj(raw))
    throw new SettingsError("settings: the file must hold one JSON object");
  onlyKeys(raw, ["$schema", "version", "profile", "profiles", "providers"], "settings");
  if (raw.version !== undefined && raw.version !== SETTINGS_VERSION) {
    const got = typeof raw.version === "number" ? String(raw.version) : typeof raw.version === "string" ? `"${shown(raw.version)}"` : `a ${raw.version === null ? "null" : typeof raw.version}`;
    throw new SettingsError(`settings: version ${got} is not supported; this web command reads version ${SETTINGS_VERSION} (or a file without version)`);
  }
  if (raw.$schema !== undefined && typeof raw.$schema !== "string")
    throw new SettingsError("settings: $schema must be a string");
  const providers = defaultProviders();
  if (raw.providers !== undefined) {
    if (!isObj(raw.providers))
      throw new SettingsError("settings: providers must be an object of name -> provider");
    for (const [name, v] of Object.entries(raw.providers)) {
      if (RESERVED.includes(name))
        throw new SettingsError(`settings: providers.${shown(name)}: a built-in step name, not a provider name`);
      const f = `providers.${shown(name)}`;
      if (!new RegExp(NAME_PATTERN).test(name))
        throw new SettingsError(`settings: ${f}: a provider name is letters, digits, . _ -`);
      if (name.endsWith("-stealth"))
        throw new SettingsError(`settings: ${f}: a name ending in -stealth is kept for the stealth step`);
      if (!isObj(v))
        throw new SettingsError(`settings: ${f} must be an object`);
      onlyKeys(v, ["type", "keys", "search", "fetch", "enabled", "retryAfterDefault"], f);
      const base = Object.hasOwn(providers, name) ? providers[name] : undefined;
      if (base && v.type !== undefined && v.type !== base.type)
        throw new SettingsError(`settings: providers.${shown(name)}.type: a built-in provider keeps its type (${base.type}); give the new provider another name`);
      const typeRaw = v.type !== undefined ? v.type : base?.type;
      if (typeof typeRaw !== "string" || !PROVIDER_TYPES.includes(typeRaw)) {
        throw new SettingsError(`settings: ${f}.type must be one of ${PROVIDER_TYPES.join(", ")}${typeRaw === undefined ? " (a new name needs a type)" : `, got ${typeof typeRaw === "string" ? `"${shown(typeRaw)}"` : `a ${typeRaw === null ? "null" : typeof typeRaw}`}`}`);
      }
      const type = typeRaw;
      if (!base && SINGLE_TYPES.includes(type))
        throw new SettingsError(`settings: ${f}.type: ${type} is built in once (use the name "${type}")`);
      const e = base && base.type === type ? { ...base } : entry(type);
      if (v.keys !== undefined) {
        if (!KEYED_TYPES.includes(type))
          throw new SettingsError(`settings: ${f}.keys: type ${type} takes no keys${type.startsWith("monid") ? " (Monid uses the key stored in the monid CLI)" : ""}`);
        e.keys = typeof v.keys === "string" ? [v.keys] : strList(v.keys, `${f}.keys`);
        e.keys.forEach((k, i) => {
          if (k.startsWith("$") && !/^\$[A-Za-z_][A-Za-z0-9_]*$/.test(k))
            throw new SettingsError(`settings: ${f}.keys[${i}]: a reference is $ and a variable name`);
          if (!k.startsWith("$") && codePoints(k) < MIN_KEY_CHARS)
            throw new SettingsError(`settings: ${f}.keys[${i}]: a literal key is at least ${MIN_KEY_CHARS} characters`);
          if (!k.startsWith("$") && !usableKey(k))
            throw new SettingsError(`settings: ${f}.keys[${i}]: a literal key may hold no control character or unpaired surrogate`);
        });
      }
      for (const job of ["search", "fetch"]) {
        if (v[job] === undefined)
          continue;
        if (!(ARGV_JOBS[type] ?? []).includes(job))
          throw new SettingsError(`settings: ${f}.${job}: type ${type} takes no ${job} command line`);
        e[job] = strList(v[job], `${f}.${job}`);
        if (/[{}]/.test(e[job][0]))
          throw new SettingsError(`settings: ${f}.${job}[0]: the program is a fixed name or path, not a placeholder`);
      }
      if (v.enabled !== undefined) {
        if (typeof v.enabled !== "boolean")
          throw new SettingsError(`settings: ${f}.enabled must be true or false`);
        e.enabled = v.enabled;
      }
      if (v.retryAfterDefault !== undefined && !RATE_TYPES.includes(type))
        throw new SettingsError(`settings: ${f}.retryAfterDefault: type ${type} reports no rate limit, so a wait would never apply`);
      if (v.retryAfterDefault !== undefined) {
        if (typeof v.retryAfterDefault !== "number" || v.retryAfterDefault < 0 || v.retryAfterDefault > MAX_RETRY_AFTER_DEFAULT)
          throw new SettingsError(`settings: ${f}.retryAfterDefault must be seconds from 0 to 30`);
        e.retryAfterDefault = v.retryAfterDefault;
      }
      if (type === "command") {
        if (e.search === null && e.fetch === null)
          throw new SettingsError(`settings: ${f}: a command provider needs search or fetch (an argv list)`);
        if (e.fetch !== null && !e.fetch.some((a) => a.includes("{url}")))
          throw new SettingsError(`settings: ${f}.fetch must contain {url}`);
        if (e.search !== null && !e.search.some((a) => a.includes("{query}")))
          throw new SettingsError(`settings: ${f}.search must contain {query}`);
      } else if (type === "scrapling" && e.fetch !== null && !e.fetch.some((a) => a.includes("{url}"))) {
        throw new SettingsError(`settings: ${f}.fetch must contain {url}`);
      }
      providers[name] = e;
    }
  }
  const profiles = { research: structuredClone(DEFAULT_PROFILE) };
  if (raw.profiles !== undefined) {
    if (!isObj(raw.profiles))
      throw new SettingsError("settings: profiles must be an object of name -> profile");
    for (const [name, v] of Object.entries(raw.profiles)) {
      const f = `profiles.${shown(name)}`;
      if (!new RegExp(NAME_PATTERN).test(name))
        throw new SettingsError(`settings: ${f}: a profile name is letters, digits, . _ -`);
      if (!isObj(v))
        throw new SettingsError(`settings: ${f} must be an object`);
      onlyKeys(v, ["search", "fetch", "kinds"], f);
      const base = Object.hasOwn(profiles, name) ? profiles[name] : DEFAULT_PROFILE;
      const prof = { search: base.search, fetch: base.fetch, kinds: { ...base.kinds } };
      if (v.search !== undefined)
        prof.search = strList(v.search, `${f}.search`);
      if (v.fetch !== undefined)
        prof.fetch = strList(v.fetch, `${f}.fetch`);
      if (v.kinds !== undefined) {
        if (!isObj(v.kinds))
          throw new SettingsError(`settings: ${f}.kinds must be an object`);
        onlyKeys(v.kinds, [...KINDS], `${f}.kinds`);
        for (const [k, kv] of Object.entries(v.kinds)) {
          const kf = `${f}.kinds.${k}`;
          if (!isObj(kv))
            throw new SettingsError(`settings: ${kf} must be an object`);
          onlyKeys(kv, [...KIND_JOBS[k]], kf);
          const o = { ...prof.kinds[k] ?? {} };
          if (kv.search !== undefined)
            o.search = strList(kv.search, `${kf}.search`);
          if (kv.fetch !== undefined)
            o.fetch = strList(kv.fetch, `${kf}.fetch`);
          prof.kinds[k] = o;
        }
      }
      profiles[name] = prof;
    }
  }
  for (const [pname, prof] of Object.entries(profiles)) {
    const lists = [
      [`profiles.${pname}.search`, prof.search, "search"],
      [`profiles.${pname}.fetch`, prof.fetch, "fetch"],
      ...Object.entries(prof.kinds).flatMap(([k, o]) => [
        ...o?.search ? [[`profiles.${pname}.kinds.${k}.search`, o.search, "search"]] : [],
        ...o?.fetch ? [[`profiles.${pname}.kinds.${k}.fetch`, o.fetch, "fetch"]] : []
      ])
    ];
    for (const [f, list, job] of lists) {
      list.forEach((n, i) => {
        const e = Object.hasOwn(providers, n) ? providers[n] : undefined;
        if (list.indexOf(n) !== i)
          throw new SettingsError(`settings: ${f}[${i}]: "${n}" is listed twice`);
        if (!e)
          throw new SettingsError(`settings: ${f}[${i}] names "${shown(n)}", which is not a provider (built in or under providers)`);
        const can = e.type === "command" ? job === "search" ? e.search !== null : e.fetch !== null : CAN[e.type][job];
        if (!can)
          throw new SettingsError(`settings: ${f}[${i}]: "${n}" (type ${e.type}) cannot ${job}`);
      });
    }
  }
  let defaultProfile = "research";
  if (raw.profile !== undefined) {
    if (typeof raw.profile !== "string" || !Object.hasOwn(profiles, raw.profile))
      throw new SettingsError(`settings: profile must name one of the profiles (${Object.keys(profiles).join(", ")})`);
    defaultProfile = raw.profile;
  }
  return { providers, profiles, defaultProfile };
}
function loadSettings(env, profileFlag = null, read = readOrNull) {
  const path = settingsPath(env);
  const text = path === null ? null : read(path);
  let settings = defaultSettings();
  if (text !== null) {
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new SettingsError(`settings: ${path} is not valid JSON`);
    }
    settings = parseSettings(raw);
  }
  const profile = profileFlag ?? env.RESEARCH_SKILL_PROFILE ?? settings.defaultProfile;
  if (!Object.hasOwn(settings.profiles, profile)) {
    throw new SettingsError(`settings: the profile asked for (--profile, else RESEARCH_SKILL_PROFILE, else the file's profile) is not defined (defined: ${Object.keys(settings.profiles).map(shown).join(", ")})`);
  }
  return { settings, path, found: text !== null, profile };
}
function readOrNull(p) {
  try {
    return readFileSync(p, "utf8");
  } catch (e) {
    if (e.code === "ENOENT")
      return null;
    throw new SettingsError(`settings: ${p} cannot be read (${e.code ?? "error"})`);
  }
}
function resolveKeys(keys, env) {
  return keys.flatMap((k) => {
    if (!k.startsWith("$"))
      return usableKey(k) ? [k] : [];
    const name = k.slice(1);
    const raw = Object.hasOwn(env, name) ? env[name] : undefined;
    if (typeof raw !== "string")
      return [];
    return raw.split(",").map((x) => x.trim()).filter(usableKey);
  });
}
function usableKey(k) {
  return codePoints(k) >= MIN_KEY_CHARS && !/[\u0000-\u001f\u007f]/.test(k) && wellFormed(k);
}
function codePoints(s) {
  return [...s].length;
}
var LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
function wellFormed(s) {
  return !new RegExp(LONE_SURROGATE.source).test(s);
}
function shown(v) {
  const s = typeof v === "string" ? v : typeof v;
  const j = JSON.stringify(s.replace(LONE_SURROGATE, "�")).slice(1, -1);
  return j.length > 80 ? j.slice(0, 79) + "…" : j;
}
function keyVars(s) {
  return [...new Set(Object.values(s.providers).flatMap((e) => e.keys.filter((k) => k.startsWith("$")).map((k) => k.slice(1))))];
}
function orderFor(l, job, kind) {
  const prof = l.settings.profiles[l.profile];
  const k = kind === null ? undefined : prof.kinds[kind]?.[job];
  return k ?? prof[job];
}

// src/web/html.ts
var ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
function codePoint(n) {
  if (!Number.isFinite(n) || n <= 0 || n > 1114111 || n >= 55296 && n <= 57343)
    return "�";
  return String.fromCodePoint(n);
}
function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
    const lower = e.toLowerCase();
    if (lower.startsWith("#x"))
      return codePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#"))
      return ENTITIES[lower] ?? codePoint(parseInt(lower.slice(1), 10));
    return ENTITIES[lower] ?? m;
  });
}
function htmlTitle(html) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decode(m[1]).replace(/\s+/g, " ").trim() : "";
}
function htmlToText(html) {
  let s = html.replace(/<!--[\s\S]*?-->/g, "");
  for (const tag of ["script", "style", "nav", "header", "footer", "noscript", "template", "svg"]) {
    s = s.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), " ");
  }
  s = s.replace(/<head\b[\s\S]*?<\/head\s*>/gi, " ");
  s = s.replace(/<a\b[^>]*?href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a\s*>/gi, (_m, _q, d1, d2, d3, inner) => {
    const href = d1 ?? d2 ?? d3 ?? "";
    const label = (inner ?? "").replace(/<[^>]+>/g, "").trim();
    if (!href || href.startsWith("#") || href.startsWith("javascript:"))
      return label;
    return label ? `${label} (${href})` : href;
  });
  s = s.replace(/<(br|hr)\b[^>]*>/gi, `
`);
  s = s.replace(/<\/?(p|div|section|article|main|li|ul|ol|tr|table|h[1-6]|pre|blockquote|dd|dt|dl)\b[^>]*>/gi, `
`);
  s = s.replace(/<[^>]+>/g, "");
  s = decode(s);
  return s.split(`
`).map((l) => l.replace(/[ \t\r\f\v]+/g, " ").trim()).join(`
`).replace(/\n{3,}/g, `

`).trim();
}

// src/web/providers.ts
var loadedCache = new WeakMap;
function loaded(deps) {
  if (deps.settings)
    return deps.settings;
  let l = loadedCache.get(deps.env);
  if (!l) {
    l = loadSettings(deps.env);
    loadedCache.set(deps.env, l);
  }
  return l;
}
function entryOf(deps, provider) {
  return loaded(deps).settings.providers[provider];
}
function keysOf(deps, provider) {
  const e = entryOf(deps, provider);
  return e ? resolveKeys(e.keys, deps.env) : [];
}
function allKeys(deps) {
  return Object.keys(loaded(deps).settings.providers).flatMap((p) => keysOf(deps, p));
}
var BUILTIN_KEY_VARS = ["EXA_API_KEY", "TINYFISH_API_KEY", "FIRECRAWL_API_KEY", "MONID_API_KEY", "SEMANTIC_SCHOLAR_API_KEY"];
function secretVars(deps) {
  return [...new Set([...BUILTIN_KEY_VARS, ...keyVars(loaded(deps).settings)])];
}
function makeEnvRedactor(env) {
  return redactorFor(BUILTIN_KEY_VARS.flatMap((v) => resolveKeys([`$${v}`], env)));
}
function secretValues(deps) {
  const vars = secretVars(deps).flatMap((v) => resolveKeys([`$${v}`], deps.env));
  return [...new Set([...vars, ...allKeys(deps)])];
}
function makeRedactor(deps) {
  return redactorFor(secretValues(deps));
}
function holdsKey(deps, s) {
  return makeRedactor(deps)(s) !== s;
}
function redactorFor(keys) {
  const forms = new Set;
  for (const k of keys) {
    if (k.length === 0)
      continue;
    forms.add(k);
    forms.add(JSON.stringify(k).slice(1, -1));
    try {
      forms.add(encodeURIComponent(k));
    } catch {}
  }
  const list = [...forms].sort((a, b) => b.length - a.length);
  return (s) => list.reduce((acc, k) => acc.split(k).join("***"), s);
}
function alphaxivScript(deps) {
  if (deps.env.ALPHAXIV_SCRIPT)
    return deps.env.ALPHAXIV_SCRIPT;
  return deps.alphaxivDefault ?? null;
}
function browseXScript(deps) {
  if (deps.env.BROWSE_X_SCRIPT)
    return deps.env.BROWSE_X_SCRIPT;
  return deps.env.HOME ? join4(deps.env.HOME, ".pi", "agent", "skills", "browse-x", "scripts", "browse-x.ts") : null;
}
function serviceId(deps, provider) {
  const e = entryOf(deps, provider);
  if (!e)
    return `unknown:${provider}`;
  if (e.type === "monid" || e.type === "monid-tinyfish")
    return "monid";
  if (e.type === "command")
    return `command:${provider}`;
  const keys = keysOf(deps, provider);
  if (keys.length === 0)
    return e.type;
  return `${e.type}:${createHash2("sha256").update([...keys].sort().join(`
`)).digest("hex").slice(0, 16)}`;
}
function missing(deps, provider, job) {
  const e = entryOf(deps, provider);
  if (!e)
    return "unknown";
  if (!e.enabled)
    return "off";
  switch (e.type) {
    case "exa":
    case "tinyfish":
    case "firecrawl":
      return keysOf(deps, provider).length > 0 ? null : "no-key";
    case "monid":
    case "monid-tinyfish":
      return deps.which("monid") ? null : "no-tool";
    case "scrapling":
      return deps.which(e.fetch?.[0] ?? "scrapling") ? null : "no-tool";
    case "command": {
      const progs = (job === undefined ? [e.search, e.fetch] : [job === "search" ? e.search : e.fetch]).filter((x) => x !== null).map((a) => a[0]);
      return progs.some((p) => deps.which(p)) ? null : "no-tool";
    }
    case "browser":
      return deps.which("agent-browser") ? null : "no-tool";
    case "bird":
      return deps.which("bird") ? null : "no-tool";
    case "browse-x": {
      const f = browseXScript(deps);
      return deps.which("bun") && f !== null && existsSync2(f) ? null : "no-tool";
    }
    case "semanticscholar":
    case "openalex":
    case "crossref":
    case "arxiv":
      return null;
    case "alphaxiv": {
      const f = alphaxivScript(deps);
      return deps.which("bash") && f !== null && existsSync2(f) ? null : "no-tool";
    }
  }
}
function canDo(deps, provider, job) {
  const e = entryOf(deps, provider);
  if (!e)
    return false;
  return e.type === "command" ? job === "search" ? e.search !== null : e.fetch !== null : CAN[e.type][job];
}
function isTimeout(e) {
  const name = e?.name;
  return name === "TimeoutError" || name === "AbortError";
}
async function httpCall(deps, url, init, timeoutMs) {
  try {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = deps.signal ? AbortSignal.any([timeout, deps.signal]) : timeout;
    const redirect = init.redirect ?? "manual";
    const res = await deps.http(url, { ...init, redirect, signal });
    if (redirect !== "follow" && (res.type === "opaqueredirect" || res.status >= 300 && res.status < 400)) {
      await res.body?.cancel().catch(() => {
        return;
      });
      return { kind: "error", detail: "provider-redirect" };
    }
    const body = await res.text();
    return { kind: "response", status: res.status, contentType: res.headers.get("content-type") ?? "", body, retryAfter: res.headers.get("retry-after") };
  } catch (e) {
    if (isTimeout(e))
      return { kind: "timeout" };
    return { kind: "error", detail: "network" };
  }
}
function turnOf(deps, provider, n) {
  if (n <= 1)
    return 0;
  const dir = stateDir(deps.env);
  const t = deps.turn ? deps.turn(provider) : dir === null ? null : takeTurn(dir, provider);
  return t ?? Math.floor(deps.random() * n);
}
async function withKey(deps, provider, budgetMs, call) {
  const deadline = deps.now() + budgetMs;
  const keys = keysOf(deps, provider);
  const actor = import_xstate_development_cjs.createActor(callMachine, { input: { keyCount: Math.max(1, keys.length), start: keys.length > 0 ? turnOf(deps, provider, keys.length) : 0, retryDefaultS: retryDefault(deps, provider) } });
  actor.start();
  let last = { kind: "timeout" };
  while (actor.getSnapshot().status !== "done") {
    const left = deadline - deps.now();
    if (left <= 0 || deps.signal?.aborted) {
      actor.send({ type: "OUT_OF_TIME" });
      continue;
    }
    const budget = AbortSignal.timeout(left);
    const d = { ...deps, signal: deps.signal ? AbortSignal.any([deps.signal, budget]) : budget };
    const key = keys.length > 0 ? keys[currentKey(actor.getSnapshot().context)] : null;
    last = await call(key, d);
    if (deps.now() > deadline || deps.signal?.aborted) {
      last = { kind: "timeout" };
      actor.send({ type: "OUT_OF_TIME" });
      continue;
    }
    actor.send({ type: "RESULT", status: last.kind === "response" ? last.status : null, retryAfter: last.kind === "response" ? last.retryAfter ?? null : null, now: Date.now() });
  }
  const out = actor.getSnapshot().output;
  actor.stop();
  if (out.timedOut)
    return { kind: "timeout" };
  return out.kind === "rateLimited" && last.kind === "response" ? { ...last, waitMs: out.waitMs } : last;
}
function decide429(deps, provider, retryAfter) {
  const actor = import_xstate_development_cjs.createActor(callMachine, { input: { keyCount: 1, start: 0, retryDefaultS: retryDefault(deps, provider) } });
  actor.start();
  actor.send({ type: "RESULT", status: 429, retryAfter, now: Date.now() });
  const w = actor.getSnapshot().output.waitMs;
  actor.stop();
  return w;
}
function retryDefault(deps, provider) {
  const e = entryOf(deps, provider);
  return e?.retryAfterDefault ?? DEFAULT_RETRY_SECONDS[e?.type ?? provider] ?? 0;
}
function parseJson(body) {
  try {
    return JSON.parse(body);
  } catch {
    return;
  }
}
function siteQuery(q) {
  if (q.domains.length === 0)
    return q.query;
  return `${q.query} ${q.domains.map((d) => `site:${d}`).join(" OR ")}`;
}
function toDate(v) {
  if (typeof v !== "string")
    return null;
  const t = v.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(t);
  if (!m)
    return null;
  if (!isCalendarDay(Number(m[1]), Number(m[2]), Number(m[3])))
    return null;
  if (m[4] === "")
    return `${m[1]}-${m[2]}-${m[3]}`;
  if (!/^[T ]\d{2}:\d{2}/.test(m[4]))
    return null;
  const inst = Date.parse(t.replace(" ", "T"));
  return Number.isNaN(inst) ? null : new Date(inst).toISOString().slice(0, 10);
}
function isIsoDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m !== null && isCalendarDay(Number(m[1]), Number(m[2]), Number(m[3]));
}
function crossrefDate(parts) {
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > 3 || parts.some((n) => typeof n !== "number" || !Number.isInteger(n)))
    return null;
  const [y, m = 1, d = 1] = parts;
  if (!isCalendarDay(y, m, d))
    return null;
  return parts.map((n, i) => i === 0 ? String(n).padStart(4, "0") : String(n).padStart(2, "0")).join("-");
}
function str(v) {
  return typeof v === "string" ? v : "";
}
function skipOf(r) {
  if (r.kind === "timeout")
    return { kind: "skip", http: "timeout" };
  if (r.kind === "error")
    return { kind: "skip", http: r.detail };
  if (r.status < 200 || r.status >= 300)
    return { kind: "skip", http: String(r.status), waitMs: r.waitMs };
  return null;
}
async function searchWith(deps, provider, q) {
  const t = deps.searchTimeoutMs;
  const type = entryOf(deps, provider)?.type ?? provider;
  switch (type) {
    case "monid":
      return searchMonid(deps, provider, q);
    case "semanticscholar":
      return searchSemanticScholar(deps, provider, q);
    case "openalex":
      return searchOpenAlex(deps, q, provider);
    case "arxiv":
      return searchArxiv(deps, q, provider);
    case "bird":
      return searchBird(deps, q, provider);
    case "browse-x":
      return searchBrowseX(deps, q, provider);
    case "command":
      return searchCommand(deps, provider, q);
    case "exa":
    case "tinyfish":
    case "firecrawl":
      break;
    default:
      return { kind: "skip", http: "cannot-search" };
  }
  if (type === "exa") {
    const payload = {
      query: q.query,
      numResults: q.n,
      type: "auto",
      contents: { highlights: { maxCharacters: 300 } }
    };
    if (q.domains.length > 0)
      payload.includeDomains = q.domains;
    if (q.since)
      payload.startPublishedDate = `${q.since}T00:00:00.000Z`;
    if (q.until)
      payload.endPublishedDate = `${q.until}T23:59:59.999Z`;
    const r = await withKey(deps, provider, t, (key, d) => httpCall(d, "https://api.exa.ai/search", {
      method: "POST",
      headers: { "x-api-key": key ?? "", "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }, t));
    const skip = skipOf(r);
    if (skip)
      return skip;
    const body = parseJson(r.body);
    if (!body || !Array.isArray(body.results))
      return { kind: "skip", http: "bad-answer" };
    return {
      kind: "hits",
      hits: validHits(body.results, (x) => ({
        title: str(x.title),
        url: str(x.url),
        date: toDate(x.publishedDate),
        snippet: Array.isArray(x.highlights) ? x.highlights.filter((h) => typeof h === "string").join(" ") : ""
      }))
    };
  }
  if (type === "tinyfish") {
    const r = await withKey(deps, provider, t, (key, d) => httpCall(d, `https://api.search.tinyfish.ai?query=${encodeURIComponent(siteQuery(q))}`, {
      method: "GET",
      headers: { "X-API-Key": key ?? "" }
    }, t));
    const skip = skipOf(r);
    if (skip)
      return skip;
    const body = parseJson(r.body);
    if (!body || !Array.isArray(body.results))
      return { kind: "skip", http: "bad-answer" };
    return {
      kind: "hits",
      hits: validHits(body.results, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.published_date ?? x.date), snippet: str(x.snippet) }))
    };
  }
  const r = await withKey(deps, provider, t, (key, d) => httpCall(d, "https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: siteQuery(q), limit: q.n })
  }, t));
  const skip = skipOf(r);
  if (skip)
    return skip;
  const body = parseJson(r.body);
  if (!body || body.success !== true || !body.data)
    return { kind: "skip", http: "bad-answer" };
  const list = Array.isArray(body.data) ? body.data : body.data.web ?? [];
  return {
    kind: "hits",
    hits: validHits(list, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.date ?? x.publishedDate), snippet: str(x.description ?? x.markdown) }))
  };
}
function providerError(r) {
  if (r.kind === "timeout")
    return { kind: "timeout" };
  if (r.kind === "error")
    return { kind: "error", detail: r.detail };
  if (r.status < 200 || r.status >= 300)
    return { kind: "error", detail: `provider-http${r.status}`, waitMs: r.status === 429 ? r.waitMs ?? 0 : undefined };
  return null;
}
var READER_MAX_AGE_S = 3600;
function readerMaxAge(fresh) {
  return fresh ? 0 : READER_MAX_AGE_S;
}
async function fetchTinyfish(deps, url, provider = "tinyfish", fresh = false) {
  const r = await withKey(deps, provider, deps.fetchTimeoutMs, (key, d) => httpCall(d, "https://api.fetch.tinyfish.ai", {
    method: "POST",
    headers: { "X-API-Key": key ?? "", "Content-Type": "application/json" },
    body: JSON.stringify({ urls: [url], format: "markdown", links: false, image_links: false, ttl: readerMaxAge(fresh) })
  }, deps.fetchTimeoutMs));
  const err = providerError(r);
  if (err)
    return err;
  const body = parseJson(r.body);
  const hit = body?.results?.[0];
  if (hit) {
    const text = typeof hit.text === "string" ? hit.text : hit.text == null ? "" : JSON.stringify(hit.text);
    return { kind: "page", status: 200, text, title: str(hit.title) };
  }
  const e = body?.errors?.[0];
  if (e && typeof e.status === "number")
    return { kind: "page", status: e.status, text: "", title: "" };
  return { kind: "error", detail: "provider-error" };
}
async function fetchExa(deps, url, provider = "exa", fresh = false) {
  const r = await withKey(deps, provider, deps.fetchTimeoutMs, (key, d) => httpCall(d, "https://api.exa.ai/contents", {
    method: "POST",
    headers: { "x-api-key": key ?? "", "Content-Type": "application/json" },
    body: JSON.stringify({ urls: [url], text: true, maxAgeHours: readerMaxAge(fresh) / 3600 })
  }, deps.fetchTimeoutMs));
  const err = providerError(r);
  if (err)
    return err;
  const body = parseJson(r.body);
  const hit = body?.results?.[0];
  if (hit)
    return { kind: "page", status: 200, text: str(hit.text), title: str(hit.title) };
  const code = body?.statuses?.[0]?.error?.httpStatusCode;
  if (typeof code === "number")
    return { kind: "page", status: code, text: "", title: "" };
  return { kind: "error", detail: "provider-error" };
}
async function fetchFirecrawl(deps, url, stealth, wait, provider = "firecrawl", fresh = false) {
  const payload = { url, formats: ["markdown"], onlyMainContent: true, maxAge: readerMaxAge(fresh) * 1000 };
  if (wait !== null)
    payload.waitFor = wait;
  if (stealth)
    payload.proxy = "stealth";
  const r = await withKey(deps, provider, deps.fetchTimeoutMs, (key, d) => httpCall(d, "https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }, deps.fetchTimeoutMs));
  const err = providerError(r);
  if (err)
    return err;
  const body = parseJson(r.body);
  if (!isRec(body) || body.success !== true || !isRec(body.data))
    return { kind: "error", detail: "provider-error" };
  const meta = isRec(body.data.metadata) ? body.data.metadata : {};
  const t0 = Array.isArray(meta.title) ? meta.title[0] : meta.title;
  const md = body.data.markdown;
  if (md !== undefined && md !== null && typeof md !== "string")
    return { kind: "error", detail: "provider-error" };
  const title = typeof t0 === "string" ? t0 : "";
  return { kind: "page", status: typeof meta.statusCode === "number" ? meta.statusCode : 200, text: md ?? "", title };
}
var UA = "Mozilla/5.0 (compatible; web-fetch/1.0; +https://github.com/)";
var TEXT_TYPES = /^(text\/markdown|text\/x-markdown|text\/plain|application\/json|text\/csv|application\/x-yaml|text\/yaml|application\/yaml|application\/xml|text\/xml)/i;
function indentJson(body, contentType) {
  if (!/^application\/([\w.+-]*\+)?json\b/i.test(contentType.trim()))
    return body;
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
function plainHeaders(accept, fresh) {
  return fresh ? { Accept: accept, "User-Agent": UA, "Cache-Control": "no-cache" } : { Accept: accept, "User-Agent": UA };
}
async function fetchPlainText(deps, url, fresh = false) {
  const r = await httpCall(deps, url, {
    headers: plainHeaders("text/markdown, text/plain;q=0.9, */*;q=0.5", fresh),
    redirect: "follow"
  }, deps.fetchTimeoutMs);
  if (r.kind !== "response")
    return r.kind === "timeout" ? r : { kind: "error", detail: r.detail };
  const ok = r.status >= 200 && r.status < 300;
  if (ok && !TEXT_TYPES.test(r.contentType))
    return { kind: "error", detail: "not-text" };
  return { kind: "page", status: r.status, text: ok ? indentJson(r.body, r.contentType) : r.body.slice(0, 2999), title: "", contentType: r.contentType };
}
function isTextType(contentType) {
  return /^(text\/|application\/(xhtml\+xml|xml|json|[\w.+-]*\+(json|xml)|x-yaml|yaml|javascript|x-ndjson)\b)/i.test(contentType.trim());
}
async function fetchPlainHtml(deps, url, fresh = false) {
  const r = await httpCall(deps, url, {
    headers: plainHeaders("text/html, text/markdown;q=0.9, */*;q=0.5", fresh),
    redirect: "follow"
  }, deps.fetchTimeoutMs);
  if (r.kind !== "response")
    return r.kind === "timeout" ? r : { kind: "error", detail: r.detail };
  if (/^application\/pdf/i.test(r.contentType))
    return { kind: "error", detail: "pdf" };
  const sniffHtml = /^\s*<(!doctype|html)/i.test(r.body);
  if (!isTextType(r.contentType) && !(r.contentType === "" && sniffHtml))
    return { kind: "error", detail: "not-text" };
  const isHtml = /html/i.test(r.contentType) || sniffHtml;
  const text = isHtml ? htmlToText(r.body) : r.body;
  return { kind: "page", status: r.status, text, title: isHtml ? htmlTitle(r.body) : "", contentType: r.contentType };
}
var BROWSER_TITLE_TIMEOUT_MS = 1e4;
var BROWSER_CLOSE_TIMEOUT_MS = 5000;
var browserQueue = Promise.resolve();
function fetchBrowser(deps, url, wait) {
  const deadline = deps.now() + deps.fetchTimeoutMs;
  const left = () => deadline - deps.now();
  const over = () => left() <= 0 || deps.signal?.aborted === true;
  let answered;
  let failed;
  const answer = new Promise((res, rej) => {
    answered = res;
    failed = rej;
  });
  const close = async (session) => {
    await deps.exec("agent-browser", ["--session", session, "close"], BROWSER_CLOSE_TIMEOUT_MS);
  };
  const run = async () => {
    const session = `web-${deps.pid}`;
    if (over()) {
      answered({ kind: "timeout" });
      return;
    }
    let opened = false;
    try {
      const r = await steps(session, () => {
        opened = true;
      });
      answered(r);
    } catch (e) {
      failed(e);
    } finally {
      if (opened)
        await close(session).catch(() => {
          return;
        });
    }
  };
  const steps = async (session, markOpened) => {
    const probe = await httpCall(deps, url, { headers: { Accept: "text/html, */*;q=0.5", "User-Agent": UA }, redirect: "follow" }, left());
    if (probe.kind === "response" && (probe.status === 404 || probe.status === 410)) {
      return { kind: "page", status: probe.status, text: "", title: "" };
    }
    if (over())
      return { kind: "timeout" };
    {
      markOpened();
      const open = await deps.exec("agent-browser", ["--session", session, "open", url], left(), deps.signal);
      if (open.timedOut || over())
        return { kind: "timeout" };
      if (open.code !== 0)
        return { kind: "error", detail: "browser-open" };
      if (wait !== null) {
        if (wait >= left())
          return { kind: "timeout" };
        const w = await deps.exec("agent-browser", ["--session", session, "wait", String(wait)], left(), deps.signal);
        if (w.timedOut || over())
          return { kind: "timeout" };
        if (w.code !== 0)
          return { kind: "error", detail: "browser-wait" };
      }
      const title = await deps.exec("agent-browser", ["--session", session, "get", "title"], Math.min(BROWSER_TITLE_TIMEOUT_MS, left()), deps.signal);
      if (title.timedOut || over())
        return { kind: "timeout" };
      const body = await deps.exec("agent-browser", ["--session", session, "get", "text", "body"], left(), deps.signal);
      if (body.timedOut || over())
        return { kind: "timeout" };
      if (body.code !== 0)
        return { kind: "error", detail: "browser-text" };
      return { kind: "page", status: 200, text: body.stdout.trim(), title: title.code === 0 ? title.stdout.trim() : "" };
    }
  };
  const p = browserQueue.then(run, run);
  browserQueue = p.catch(() => {
    return;
  });
  return answer;
}
async function fetchBird(deps, url, handle = null, provider = "bird") {
  const args = handle === null ? ["--backend", "fxtwitter", "read", url, "--plain"] : ["--backend", "fxtwitter", "user-tweets", handle, "--plain"];
  const r = await deps.exec("bird", args, deps.fetchTimeoutMs, deps.signal);
  if (r.timedOut)
    return { kind: "timeout" };
  if (r.code !== 0 && /\b429\b|rate limit/i.test(r.stderr))
    return { kind: "error", detail: "provider-http429", waitMs: decide429(deps, provider, retryAfterIn(r.stderr)) };
  if (r.code !== 0 && handle !== null)
    return { kind: "error", detail: "bird-error" };
  if (r.code !== 0) {
    if (/not found|404|does not exist/i.test(r.stderr + r.stdout))
      return { kind: "page", status: 404, text: "", title: "" };
    return { kind: "error", detail: "bird-error" };
  }
  const text = r.stdout.trim();
  const firstLine = text.split(`
`).find((l) => l.trim().length > 0) ?? "";
  return { kind: "page", status: 200, text, title: firstLine.replace(/:$/, "").trim() };
}
function parseLooseJson(out) {
  const i = out.indexOf("{");
  return i === -1 ? undefined : parseJson(out.slice(i));
}
async function monidRun(deps, provider, endpoint, args, timeoutMs) {
  const a = ["run", "-p", provider, "-e", endpoint, "-w", String(Math.max(5, Math.floor(timeoutMs / 1000) - 2)), "-j"];
  if (args.input !== undefined)
    a.push("-i", JSON.stringify(args.input));
  if (args.query !== undefined)
    a.push("--query", JSON.stringify(args.query));
  const r = await deps.exec("monid", a, timeoutMs, deps.signal);
  if (r.timedOut)
    return { kind: "timeout" };
  const j = parseLooseJson(r.stdout);
  if (!j || typeof j !== "object")
    return { kind: "error", detail: r.code === 0 ? "monid-bad-answer" : "monid-error" };
  const status = typeof j.providerResponse?.httpStatus === "number" ? j.providerResponse.httpStatus : 0;
  if (status !== 0 && (status < 200 || status >= 300))
    return { kind: "ok", status, output: undefined };
  if (r.code !== 0 || j.status !== undefined && j.status !== "COMPLETED")
    return { kind: "error", detail: "monid-run-failed" };
  return { kind: "ok", status: status || 200, output: j.output };
}
async function searchMonid(deps, provider, q) {
  const r = await monidRun(deps, "context.dev", "/web/search", { input: { query: siteQuery(q), numResults: Math.max(q.n, 5) } }, deps.searchTimeoutMs);
  if (r.kind === "timeout")
    return { kind: "skip", http: "timeout" };
  if (r.kind === "error")
    return { kind: "skip", http: r.detail };
  if (r.status < 200 || r.status >= 300)
    return { kind: "skip", http: String(r.status), waitMs: r.status === 429 ? decide429(deps, provider, null) : undefined };
  const o = r.output;
  const list = o?.results ?? o?.data;
  if (!Array.isArray(list))
    return { kind: "skip", http: "bad-answer" };
  return { kind: "hits", hits: validHits(list, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.publishedDate ?? x.date ?? x.published_date), snippet: str(x.snippet ?? x.description ?? x.text) })) };
}
async function fetchMonid(deps, url, free, provider = free ? "monid-tinyfish" : "monid", fresh = false) {
  const r = free ? await monidRun(deps, "tinyfish", "/free/fetch", { input: { urls: [url], ttl: readerMaxAge(fresh) } }, deps.fetchTimeoutMs) : await monidRun(deps, "context.dev", "/web/scrape/markdown", { query: { url, maxAgeMs: readerMaxAge(fresh) * 1000 } }, deps.fetchTimeoutMs);
  if (r.kind !== "ok")
    return r;
  if (r.status < 200 || r.status >= 300)
    return { kind: "error", detail: `provider-http${r.status}`, waitMs: r.status === 429 ? decide429(deps, provider, null) : undefined };
  const o = r.output;
  if (free) {
    const hit = o?.results?.[0];
    if (!hit)
      return { kind: "error", detail: "provider-error" };
    const text = typeof hit.text === "string" ? hit.text : hit.text == null ? "" : JSON.stringify(hit.text);
    return { kind: "page", status: 200, text, title: str(hit.title) };
  }
  const md = o?.markdown;
  if (typeof md !== "string")
    return { kind: "error", detail: "provider-error" };
  const title = /^#\s+(.+)$/m.exec(md)?.[1] ?? "";
  return { kind: "page", status: 200, text: md, title };
}
function fillArgs(argv, vars) {
  return argv.map((a) => a.replace(/\{(url|out|query|n)\}/g, (m, k) => vars[k] ?? m));
}
function scratchFile(deps) {
  const base = tempBase(deps.env);
  if (base === null)
    throw new Error("no absolute temp folder (TMPDIR, TEMP, TMP)");
  const dir = mkdtempSync(join4(base, "web-cmd-"));
  return { dir, out: join4(dir, "page.md") };
}
var SCRAPLING_FETCH = ["scrapling", "extract", "get", "{url}", "{out}"];
async function fetchCommand(deps, provider, url) {
  const e = entryOf(deps, provider);
  const argv = e?.fetch ?? (e?.type === "scrapling" ? SCRAPLING_FETCH : null);
  if (!argv)
    return { kind: "error", detail: "no-command" };
  const { dir, out } = scratchFile(deps);
  try {
    const args = fillArgs(argv, { url, out });
    const r = await deps.exec(args[0], args.slice(1), deps.fetchTimeoutMs, deps.signal);
    if (r.timedOut)
      return { kind: "timeout" };
    let text = "";
    if (argv.some((a) => a.includes("{out}"))) {
      try {
        text = readFileSync2(out, "utf8");
      } catch {
        text = "";
      }
    } else
      text = r.stdout;
    if (r.code !== 0)
      return { kind: "error", detail: "command-error" };
    if (text.trim() === "")
      return { kind: "error", detail: "command-empty" };
    const title = /^#\s+(.+)$/m.exec(text)?.[1] ?? "";
    return { kind: "page", status: 200, text: text.trim(), title };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
async function searchCommand(deps, provider, q) {
  const e = entryOf(deps, provider);
  if (!e?.search)
    return { kind: "skip", http: "no-command" };
  const { dir, out } = scratchFile(deps);
  try {
    const args = fillArgs(e.search, { query: siteQuery(q), out, n: String(q.n) });
    const r = await deps.exec(args[0], args.slice(1), deps.searchTimeoutMs, deps.signal);
    if (r.timedOut)
      return { kind: "skip", http: "timeout" };
    let raw = r.stdout;
    if (e.search.some((a) => a.includes("{out}"))) {
      try {
        raw = readFileSync2(out, "utf8");
      } catch {
        raw = "";
      }
    }
    if (r.code !== 0)
      return { kind: "skip", http: "command-error" };
    const j = parseJson(raw.trim());
    const list = Array.isArray(j) ? j : j?.results;
    if (!Array.isArray(list))
      return { kind: "skip", http: "bad-answer" };
    return { kind: "hits", hits: validHits(list, (x) => ({ title: str(x.title), url: str(x.url), date: toDate(x.date), snippet: str(x.snippet) })) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
var POLITE = (deps) => deps.env.RESEARCH_SKILL_MAILTO ? { "User-Agent": `research-skill (mailto:${deps.env.RESEARCH_SKILL_MAILTO})` } : { "User-Agent": "research-skill" };
async function searchSemanticScholar(deps, provider, q) {
  const params = new URLSearchParams({ query: q.query, limit: String(q.n), fields: "title,url,year,publicationDate,externalIds,abstract,venue,citationCount" });
  if (q.since || q.until)
    params.set("publicationDateOrYear", `${q.since ?? ""}:${q.until ?? ""}`);
  const u = `https://api.semanticscholar.org/graph/v1/paper/search?${params}`;
  const call = (key, d) => httpCall(d, u, { headers: { ...POLITE(deps), ...key ? { "x-api-key": key } : {} } }, deps.searchTimeoutMs);
  const r = await withKey(deps, provider, deps.searchTimeoutMs, (k, d) => call(k, d));
  const skip = skipOf(r);
  if (skip)
    return skip;
  const body = parseJson(r.body);
  if (!body || !Array.isArray(body.data))
    return { kind: "skip", http: "bad-answer" };
  return {
    kind: "hits",
    hits: validHits(body.data, (x) => {
      const doi = str(x.externalIds?.DOI);
      const meta = [str(x.venue), typeof x.citationCount === "number" ? `${x.citationCount} citations` : "", doi ? `doi:${doi}` : ""].filter(Boolean).join("; ");
      const year = typeof x.year === "number" ? String(x.year) : "";
      const date = toDate(x.publicationDate);
      return { title: str(x.title), url: doi ? `https://doi.org/${doi}` : str(x.url), date, snippet: [date === null && year ? `year ${year}` : "", meta, str(x.abstract)].filter(Boolean).join(" | ") };
    })
  };
}
async function searchOpenAlex(deps, q, provider = "openalex") {
  const params = new URLSearchParams({ search: q.query, "per-page": String(q.n) });
  const filters = [];
  if (q.since)
    filters.push(`from_publication_date:${q.since}`);
  if (q.until)
    filters.push(`to_publication_date:${q.until}`);
  if (filters.length > 0)
    params.set("filter", filters.join(","));
  if (deps.env.RESEARCH_SKILL_MAILTO)
    params.set("mailto", deps.env.RESEARCH_SKILL_MAILTO);
  const r = await withKey(deps, provider, deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://api.openalex.org/works?${params}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
  const skip = skipOf(r);
  if (skip)
    return skip;
  const body = parseJson(r.body);
  if (!body || !Array.isArray(body.results))
    return { kind: "skip", http: "bad-answer" };
  return {
    kind: "hits",
    hits: validHits(body.results, (x) => {
      const doi = str(x.doi);
      const loc = x.primary_location;
      const meta = [str(loc?.source?.display_name), typeof x.cited_by_count === "number" ? `${x.cited_by_count} citations` : "", x.is_retracted === true ? "RETRACTED" : ""].filter(Boolean).join("; ");
      return { title: str(x.title ?? x.display_name), url: doi || str(x.id), date: toDate(x.publication_date), snippet: meta };
    })
  };
}
var CROSSREF_MAX_PAGES = 10;
async function checkRetraction(deps, rawDoi) {
  const doi = rawDoi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:/i, "").trim();
  const mailto = deps.env.RESEARCH_SKILL_MAILTO ? `&mailto=${encodeURIComponent(deps.env.RESEARCH_SKILL_MAILTO)}` : "";
  const fail = (detail, waitMs) => ({ doi, status: "error", notices: [], detail, waitMs });
  const items = [];
  let cursor = "*";
  let total = null;
  for (let page = 0;; page++) {
    if (page >= CROSSREF_MAX_PAGES)
      return fail(`more than ${CROSSREF_MAX_PAGES * 100} notices; check incomplete`);
    const r = await withKey(deps, "crossref", deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://api.crossref.org/v1/works?filter=updates:${encodeURIComponent(doi)}&rows=100&cursor=${encodeURIComponent(cursor)}${mailto}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
    if (r.kind !== "response")
      return fail(r.kind === "timeout" ? "timeout" : r.detail);
    if (r.status !== 200)
      return fail(`http${r.status}`, r.waitMs);
    const body = parseJson(r.body);
    const got = body?.message?.items;
    const t = body?.message?.["total-results"];
    if (!Array.isArray(got) || got.some((x) => !isRec(x)) || typeof t !== "number" || !Number.isInteger(t) || t < 0)
      return fail("bad-answer");
    if (total !== null && t !== total)
      return fail("total changed between pages; check incomplete");
    total = t;
    items.push(...got);
    if (items.length > total)
      return fail("more notices than Crossref's total; check incomplete");
    if (items.length === total)
      break;
    const next = body?.message?.["next-cursor"];
    if (got.length === 0 || typeof next !== "string" || next === "" || next === cursor)
      return fail(`${items.length} of ${total} notices and no next page; check incomplete`);
    cursor = next;
  }
  const notices = [];
  const target = doi.toLowerCase();
  for (const it of items) {
    const ups = it["update-to"];
    if (!Array.isArray(ups) || ups.some((u) => !isRec(u)))
      return fail("bad-answer: a notice without update-to");
    const mine = ups.filter((u) => str(u.DOI).toLowerCase() === target);
    if (mine.length === 0)
      return fail("bad-answer: a notice that does not name this DOI");
    for (const u of mine) {
      const type = str(u.type).trim();
      const noticeDoi = str(it.DOI).trim();
      if (type === "" || noticeDoi === "")
        return fail("bad-answer: a notice without type or DOI");
      let date = null;
      if (u.updated !== undefined) {
        const parts = u.updated?.["date-parts"];
        const first = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0] : null;
        date = crossrefDate(first);
        if (date === null)
          return fail("bad-answer: a notice date");
      }
      notices.push({ type, doi: noticeDoi, date });
    }
  }
  if (notices.length === 0) {
    const w = await withKey(deps, "crossref", deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://api.crossref.org/v1/works/${encodeURIComponent(doi)}${mailto ? `?${mailto.slice(1)}` : ""}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
    if (w.kind !== "response")
      return fail(w.kind === "timeout" ? "timeout" : w.detail);
    if (w.status === 404)
      return { doi, status: "not-found", notices: [], detail: "crossref has no such DOI" };
    if (w.status !== 200)
      return fail(`work http${w.status}`, w.waitMs);
    const wb = parseJson(w.body);
    if (!isRec(wb?.message) || str(wb.message.DOI).toLowerCase() !== target)
      return fail("bad-answer: the work record is not this DOI");
    return { doi, status: "none", notices: [], detail: "no retraction or correction notice in Crossref" };
  }
  const retracted = notices.some((n) => /retract|withdraw|removal/i.test(n.type));
  return { doi, status: retracted ? "retracted" : "notice", notices, detail: notices.map((n) => `${n.type} ${n.doi}${n.date ? ` ${n.date}` : ""}`).join("; ") };
}
function isRec(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function webUrl(v) {
  if (/\s/.test(v.trim()))
    return null;
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:")
      return null;
    if (!/^[a-z0-9.-]+\.[a-z0-9-]+$|^\[[0-9a-f:]+\]$/i.test(u.hostname) || u.username || u.password)
      return null;
    return u.href;
  } catch {
    return null;
  }
}
function validHits(list, map) {
  return list.filter(isRec).map(map).flatMap((h) => {
    const url = webUrl(h.url);
    return url === null ? [] : [{ ...h, url }];
  });
}
var birdLogin = null;
function birdLoggedIn(deps, timeoutMs = 15000) {
  if (!birdLogin)
    birdLogin = deps.exec("bird", ["check"], timeoutMs, deps.signal).then((r) => r.code === 0);
  return birdLogin;
}
async function searchBird(deps, q, provider = "bird") {
  const deadline = deps.now() + deps.searchTimeoutMs;
  if (!await birdLoggedIn(deps, Math.min(15000, deps.searchTimeoutMs)))
    return { kind: "skip", http: "no-login" };
  const left = deadline - deps.now();
  if (left <= 0)
    return { kind: "skip", http: "timeout" };
  const r = await deps.exec("bird", ["search", "--all", "--max-pages", "1", "--json", "--", q.query], left, deps.signal);
  if (r.timedOut)
    return { kind: "skip", http: "timeout" };
  if (r.code !== 0) {
    if (/missing required credentials|auth_token/i.test(r.stderr))
      return { kind: "skip", http: "no-login" };
    if (/\b429\b|rate limit/i.test(r.stderr))
      return { kind: "skip", http: "429", waitMs: decide429(deps, provider, retryAfterIn(r.stderr)) };
    return { kind: "skip", http: "bird-error" };
  }
  const j = parseJson(r.stdout.trim());
  const list = Array.isArray(j) ? j : isRec(j) ? j.tweets ?? j.data : undefined;
  if (!Array.isArray(list))
    return { kind: "skip", http: "bad-answer" };
  return { kind: "hits", hits: validHits(list, xHit).slice(0, q.n) };
}
var MONTHS2 = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
function xDate(v) {
  const iso = toDate(v);
  if (iso)
    return iso;
  if (typeof v !== "string")
    return null;
  const m = /^[A-Za-z]{3} ([A-Za-z]{3}) (\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-]\d{4}) (\d{4})$/.exec(v.trim());
  if (!m)
    return null;
  const mon = MONTHS2.indexOf(m[1].toLowerCase());
  if (mon === -1 || !isCalendarDay(Number(m[7]), mon + 1, Number(m[2])))
    return null;
  if (Number(m[3]) > 23 || Number(m[4]) > 59 || Number(m[5]) > 60 || Number(m[6].slice(1, 3)) > 23 || Number(m[6].slice(3)) > 59)
    return null;
  const sign = m[6].startsWith("-") ? -1 : 1;
  const off = sign * (Number(m[6].slice(1, 3)) * 60 + Number(m[6].slice(3))) * 60000;
  const t = Date.UTC(Number(m[7]), mon, Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])) - off;
  return new Date(t).toISOString().slice(0, 10);
}
function xHit(x) {
  const author = isRec(x.author) ? x.author : {};
  const user = str(author.username ?? author.screen_name ?? x.username);
  const id = str(x.id ?? x.id_str);
  const url = str(x.url) || (user && id ? `https://x.com/${user}/status/${id}` : "");
  return { title: user ? `@${user}` : "X post", url, date: xDate(x.createdAt ?? x.created_at ?? x.date), snippet: str(x.text ?? x.full_text) };
}
function retryAfterIn(text) {
  return /^retry-after:\s*(.+?)\s*$/im.exec(text)?.[1] ?? null;
}
async function searchBrowseX(deps, q, provider = "browse-x") {
  const f = browseXScript(deps);
  if (f === null)
    return { kind: "skip", http: "no-tool" };
  const r = await deps.exec("bun", [f, "search", q.query, "--json", "--limit", String(Math.min(q.n, 20))], deps.searchTimeoutMs, deps.signal);
  if (r.timedOut)
    return { kind: "skip", http: "timeout" };
  if (r.code !== 0) {
    const code = /HTTP (\d{3})/.exec(r.stderr)?.[1];
    return { kind: "skip", http: code ?? "browse-x-error", waitMs: code === "429" ? decide429(deps, provider, retryAfterIn(r.stderr)) : undefined };
  }
  const j = parseJson(r.stdout.trim());
  const list = Array.isArray(j) ? j : isRec(j) ? j.posts ?? j.tweets ?? j.results : undefined;
  if (!Array.isArray(list))
    return { kind: "skip", http: "bad-answer" };
  return { kind: "hits", hits: validHits(list, xHit) };
}
async function searchArxiv(deps, q, provider = "arxiv") {
  const terms = q.query.split(/\s+/).filter(Boolean).map((w) => `all:${w.replace(/[():"]/g, "")}`).join(" AND ");
  const params = new URLSearchParams({ search_query: terms, start: "0", max_results: String(q.n), sortBy: "relevance" });
  const r = await withKey(deps, provider, deps.searchTimeoutMs, (_k, d) => httpCall(d, `https://export.arxiv.org/api/query?${params}`, { headers: POLITE(deps) }, deps.searchTimeoutMs));
  const skip = skipOf(r);
  if (skip)
    return skip;
  const body = r.body;
  if (!/<feed[\s>]/.test(body))
    return { kind: "skip", http: "bad-answer" };
  const entries = body.split("<entry>").slice(1);
  const tag = (e, t) => (new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(e)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const hits = entries.map((e) => {
    const id = tag(e, "id").replace(/^http:/, "https:");
    const absId = /arxiv\.org\/abs\/([^v\s]+)/.exec(id)?.[1] ?? "";
    const date = toDate(tag(e, "published"));
    const authors = [...e.matchAll(/<name>([^<]+)<\/name>/g)].map((m) => m[1].trim());
    const who = authors.length > 2 ? `${authors[0]} et al.` : authors.join(", ");
    const overview = absId ? `overview: https://alphaxiv.org/overview/${absId}` : "";
    return { title: tag(e, "title"), url: id, date, snippet: [who, overview, tag(e, "summary")].filter(Boolean).join(" | ") };
  });
  return { kind: "hits", hits: hits.flatMap((h) => {
    const u = webUrl(h.url);
    return u !== null && arxivId(u) !== null && /^https:\/\/arxiv\.org\/abs\//.test(u) ? [{ ...h, url: u }] : [];
  }) };
}
function arxivId(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  const m = /^\/(abs|pdf|overview)\/(\d{4}\.\d{4,5})(v\d+)?(\.pdf)?\/?$/.exec(u.pathname);
  if (!m)
    return null;
  if (host === "arxiv.org" && (m[1] === "abs" || m[1] === "pdf"))
    return m[2];
  if (host === "alphaxiv.org" && (m[1] === "abs" || m[1] === "overview") && !m[4])
    return m[2];
  return null;
}
async function fetchAlphaxiv(deps, url) {
  const id = arxivId(url);
  if (id === null)
    return { kind: "error", detail: "not-arxiv" };
  const f = alphaxivScript(deps);
  if (f === null)
    return { kind: "error", detail: "no-tool" };
  const r = await deps.exec("bash", [f, "overview", id], deps.fetchTimeoutMs, deps.signal);
  if (r.timedOut)
    return { kind: "timeout" };
  if (r.code !== 0 || r.stdout.trim() === "")
    return { kind: "error", detail: "alphaxiv-error" };
  const text = r.stdout.trim();
  return { kind: "page", status: 200, text, title: (text.split(`
`).find((l) => l.trim()) ?? "").replace(/^#+\s*/, "").slice(0, 200) };
}
async function fetchBrowseX(deps, url, provider = "browse-x") {
  const f = browseXScript(deps);
  if (f === null)
    return { kind: "error", detail: "no-tool" };
  const r = await deps.exec("bun", [f, url, "--format", "markdown"], deps.fetchTimeoutMs, deps.signal);
  if (r.timedOut)
    return { kind: "timeout" };
  if (r.code !== 0) {
    const code = /HTTP (\d{3})/.exec(r.stderr)?.[1];
    if (code === "404" || code === "410")
      return { kind: "page", status: Number(code), text: "", title: "" };
    if (code !== undefined)
      return { kind: "error", detail: `provider-http${code}`, waitMs: code === "429" ? decide429(deps, provider, retryAfterIn(r.stderr)) : undefined };
    return { kind: "error", detail: "browse-x-error" };
  }
  const text = r.stdout.trim();
  return { kind: "page", status: 200, text, title: (text.split(`
`).find((l) => l.trim()) ?? "").replace(/^#+\s*/, "").slice(0, 200) };
}

// src/web/fetch.ts
var TEXT_EXT = /\.(md|txt|json|xml|csv|yaml|yml)$/i;
function isTextLike(url) {
  return url.hostname === "raw.githubusercontent.com" || TEXT_EXT.test(url.pathname);
}
var API_HOSTS = new Set(["registry.npmjs.org", "api.npmjs.org"]);
function isApiUrl(url) {
  const h = url.hostname.toLowerCase().replace(/\.$/, "");
  if (h.startsWith("api.") || API_HOSTS.has(h))
    return true;
  if (/^\/api(\/|$)/i.test(url.pathname))
    return true;
  return h === "pypi.org" && /^\/pypi\/[^/]+(\/[^/]+)?\/json\/?$/i.test(url.pathname);
}
function isPdf(url) {
  return /\.pdf$/i.test(url.pathname);
}
function isXStatus(url) {
  const host = url.hostname.replace(/^(www\.|mobile\.)/, "");
  if (host !== "x.com" && host !== "twitter.com")
    return false;
  return /^\/[^/]+\/status(es)?\/\d+/.test(url.pathname);
}
var X_RESERVED = new Set([
  "home",
  "explore",
  "search",
  "notifications",
  "messages",
  "settings",
  "i",
  "compose",
  "tos",
  "privacy",
  "login",
  "logout",
  "signup",
  "about",
  "jobs",
  "download",
  "bookmarks",
  "lists",
  "communities",
  "premium",
  "hashtag",
  "intent"
]);
function isXHost(url) {
  const host = url.hostname.replace(/^(www\.|mobile\.)/, "");
  return host === "x.com" || host === "twitter.com";
}
function xProfileHandle(url) {
  if (!isXHost(url))
    return null;
  const m = /^\/([A-Za-z0-9_]{1,15})\/?$/.exec(url.pathname);
  if (!m || X_RESERVED.has(m[1].toLowerCase()))
    return null;
  return m[1];
}
function fetchKind(url) {
  if (isXStatus(url) || xProfileHandle(url) !== null)
    return "x";
  if (url.hostname.replace(/^www\./, "") === "alphaxiv.org" && arxivId(url.href) !== null)
    return "papers";
  if (isPdf(url))
    return "pdf";
  return null;
}
function planRoutes(deps, url, wait) {
  const kind = fetchKind(url);
  const order = orderFor(loaded(deps), "fetch", wait !== null ? null : kind);
  const xUrl = kind === "x";
  const r = [];
  for (const name of order) {
    const type = entryOf(deps, name)?.type;
    if (wait !== null && type !== "firecrawl" && type !== "browser")
      continue;
    if ((type === "bird" || type === "browse-x") && !xUrl)
      continue;
    r.push(name);
    if (type === "firecrawl" && missing(deps, name) === null)
      r.push(`${name}-stealth`);
  }
  if (wait !== null)
    return r;
  if (isTextLike(url) || isApiUrl(url))
    r.unshift("plain");
  if (kind !== "pdf")
    r.push("plain-html");
  return r;
}
var REMOTE_READERS = new Set(["exa", "tinyfish", "firecrawl", "monid", "monid-tinyfish"]);
function isLocalUrl(url) {
  const h = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "0.0.0.0" || h === "::" || h === "::1")
    return true;
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 127 || a === 10 || a === 0 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127;
  }
  return /^(fe[89ab][0-9a-f]?:|f[cd][0-9a-f]{0,2}:|::ffff:)/.test(h);
}
function planRun(deps, url, wait) {
  const all = planRoutes(deps, url, wait);
  const builtin = (r) => r === "plain" || r === "plain-html";
  const local = isLocalUrl(url);
  const runs = (r) => builtin(r) || missing(deps, baseOf(r), "fetch") === null && !(local && REMOTE_READERS.has(entryOf(deps, baseOf(r))?.type ?? ""));
  return { routes: all.filter(runs), skipped: all.filter((r) => !runs(r) && !isStealth(r)) };
}
function anyRunnable(deps, routes) {
  return routes.some((r) => r === "plain" || r === "plain-html" || missing(deps, baseOf(r), "fetch") === null);
}
function runRoute(deps, route, url, wait, fresh) {
  if (route === "plain")
    return fetchPlainText(deps, url, fresh);
  if (route === "plain-html")
    return fetchPlainHtml(deps, url, fresh);
  const name = baseOf(route);
  const why = missing(deps, name, "fetch");
  if (why !== null)
    return Promise.resolve({ kind: "error", detail: why });
  const type = entryOf(deps, name).type;
  switch (type) {
    case "bird":
      return fetchBird(deps, url, xProfileHandle(new URL(url)), name);
    case "browse-x":
      return fetchBrowseX(deps, url, name);
    case "tinyfish":
      return fetchTinyfish(deps, url, name, fresh);
    case "exa":
      return fetchExa(deps, url, name, fresh);
    case "firecrawl":
      return fetchFirecrawl(deps, url, isStealth(route), wait, name, fresh);
    case "browser":
      return fetchBrowser(deps, url, wait);
    case "monid":
      return fetchMonid(deps, url, false, name, fresh);
    case "alphaxiv":
      return fetchAlphaxiv(deps, url);
    case "monid-tinyfish":
      return fetchMonid(deps, url, true, name, fresh);
    case "scrapling":
    case "command":
      return fetchCommand(deps, name, url);
    default:
      return Promise.resolve({ kind: "error", detail: "cannot-fetch" });
  }
}
function baseOf(route) {
  return isStealth(route) ? route.slice(0, -"-stealth".length) : route;
}
function minCharsFor(route, type) {
  if (type === "bird" || type === "browse-x")
    return 1;
  return route === "plain" || route === "bird" || route === "browse-x" ? 1 : MIN_PAGE_CHARS;
}
function judgeRoute(answer, route, url, type) {
  const j = judge(answer, minCharsFor(route, type));
  if (route === "plain-html" && j.outcome === "ok" && isXHost(new URL(url)))
    return { outcome: "blocked", detail: "x-shell", timedOut: false };
  return j;
}
async function safeRunRoute(deps, route, url, wait, fresh) {
  try {
    return await runRoute(deps, route, url, wait, fresh);
  } catch {
    return { kind: "error", detail: "route-exception" };
  }
}
function beforeDeadline(p, ms) {
  if (ms <= 0)
    return Promise.resolve("deadline");
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve("deadline"), ms);
    p.then((a) => {
      clearTimeout(timer);
      resolve(a);
    });
  });
}
async function runRoutes(deps, url, routes, wait = null, fresh = false) {
  const services = {};
  for (const r of routes) {
    const t = entryOf(deps, baseOf(r))?.type;
    if (t !== undefined)
      services[r] = serviceId(deps, baseOf(r));
  }
  const actor = import_xstate_development_cjs.createActor(fetchMachine, { input: { routes, services } });
  actor.start();
  const deadline = deps.now() + deps.urlTimeoutMs;
  const cut = new AbortController;
  const routeDeps = { ...deps, signal: cut.signal };
  let page = null;
  for (;; ) {
    const snap = actor.getSnapshot();
    if (snap.status === "done")
      break;
    if (snap.status === "error")
      throw snap.error;
    const route = snap.context.current;
    if (route === null)
      throw new Error(`runRoutes: machine in state ${String(snap.value)} without a route`);
    if (deadline - deps.now() <= 0) {
      cut.abort();
      actor.send({ type: "EXPIRED" });
      continue;
    }
    const answer = await beforeDeadline(safeRunRoute(routeDeps, route, url, wait, fresh), deadline - deps.now());
    if (answer === "deadline") {
      cut.abort();
      actor.send({ type: "DEADLINE" });
      continue;
    }
    if (answer.kind === "error" && answer.waitMs !== undefined) {
      const ms = Math.min(answer.waitMs, Math.max(0, deadline - deps.now()));
      if (ms > 0)
        await (deps.sleep ? deps.sleep(ms) : new Promise((res) => setTimeout(res, ms)));
    }
    let j;
    try {
      j = judgeRoute(answer, route, url, entryOf(deps, baseOf(route))?.type);
    } catch {
      j = { outcome: "failed", detail: "route-exception", timedOut: false };
    }
    if (j.outcome === "ok" && answer.kind === "page")
      page = { text: answer.text, title: answer.title };
    actor.send({ type: "OUTCOME", outcome: j.outcome, detail: j.detail, timedOut: j.timedOut });
  }
  const out = actor.getSnapshot().output;
  actor.stop();
  const tried = out.tried.filter((t) => t.outcome !== "ok");
  return { status: out.status, via: out.via, tried, page: out.status === "ok" ? page : null };
}
function cacheDir(env) {
  if (env.WEB_CACHE_DIR)
    return env.WEB_CACHE_DIR;
  const base = tempBase(env);
  return base === null ? null : join5(base, `web-cache-${userTag()}`);
}
function privateDir(dir) {
  try {
    mkdirSync2(dir, { recursive: true, mode: 448 });
    const st = lstatSync(dir);
    if (!st.isDirectory())
      return false;
    const uid = typeof process.getuid === "function" ? process.getuid() : null;
    if (uid !== null && st.uid !== uid)
      return false;
    if (uid !== null && (st.mode & 63) !== 0)
      chmodSync(dir, st.mode & 448);
    return true;
  } catch {
    return false;
  }
}
function usableCacheDir(env) {
  const dir = cacheDir(env);
  return dir !== null && privateDir(dir) ? dir : null;
}
function readableCacheDir(env) {
  const dir = cacheDir(env);
  if (dir === null)
    return null;
  try {
    const st = lstatSync(dir);
    if (!st.isDirectory())
      return null;
    const uid = typeof process.getuid === "function" ? process.getuid() : null;
    if (uid !== null && (st.uid !== uid || (st.mode & 18) !== 0))
      return null;
    return dir;
  } catch {
    return null;
  }
}
function cachePath(env, url) {
  const dir = cacheDir(env);
  return dir === null ? null : join5(dir, `${createHash3("sha1").update(url).digest("hex")}.md`);
}
var CACHE_TTL_MS = 60 * 60 * 1000;
function parseCacheHeader(line) {
  const m = /^# web fetch (?:status=\S+ )?url=(\S+) via=(\S+)( wait=(\d+))?(?= |$)(.*)$/.exec(line);
  if (!m)
    return null;
  const rest = m[5];
  const title = /^ tried=.*? chars=\d+\/\d+ truncated=(?:yes|no)(?: matches=\d+)? title="([^"]*)"/.exec(rest)?.[1] ?? "";
  return { url: m[1], via: m[2], title, wait: m[4] === undefined ? null : Number(m[4]) };
}
function urlKey(u) {
  try {
    const x = new URL(u);
    x.hash = "";
    return x.href;
  } catch {
    return u.replace(/#.*$/, "");
  }
}
function parseCacheFile(raw) {
  const nl = raw.indexOf(`
`);
  const header = parseCacheHeader(nl === -1 ? raw : raw.slice(0, nl));
  return header === null ? null : { header, text: nl === -1 ? "" : raw.slice(nl + 1) };
}
function readCache(deps, file, url) {
  if (usableCacheDir(deps.env) === null)
    return null;
  let raw;
  try {
    const fd = openSync2(file, "r");
    try {
      if (deps.now() - fstatSync(fd).mtimeMs >= CACHE_TTL_MS)
        return null;
      raw = readFileSync3(fd, "utf8");
    } finally {
      closeSync2(fd);
    }
  } catch {
    return null;
  }
  const c = parseCacheFile(raw);
  if (c === null || urlKey(c.header.url) !== urlKey(url))
    return null;
  return { via: c.header.via.replace(/^cache\((.*)\)$/, "$1"), wait: c.header.wait, title: c.header.title, text: c.text, raw };
}
function readPage(file, url) {
  try {
    const fd = openSync2(file, "r");
    try {
      const st = fstatSync(fd);
      const c = parseCacheFile(readFileSync3(fd, "utf8"));
      return c !== null && urlKey(c.header.url) === urlKey(url) ? { text: c.text, dev: st.dev, ino: st.ino } : null;
    } finally {
      closeSync2(fd);
    }
  } catch {
    return null;
  }
}
function firstLine(file) {
  const fd = openSync2(file, "r");
  try {
    const buf = Buffer.alloc(8192);
    const n = readSync(fd, buf, 0, buf.length, 0);
    const s = buf.subarray(0, n).toString("utf8");
    const nl = s.indexOf(`
`);
    return nl === -1 ? s : s.slice(0, nl);
  } finally {
    closeSync2(fd);
  }
}
function headerIndex(dir) {
  const m = new Map;
  let names = [];
  try {
    names = dir === null ? [] : readdirSync2(dir).filter((n) => n.endsWith(".md"));
  } catch {
    names = [];
  }
  for (const n of names) {
    const file = join5(dir, n);
    try {
      const h = parseCacheHeader(firstLine(file));
      if (h === null)
        continue;
      const mtime = statSync2(file).mtimeMs;
      for (const k of new Set([`=${h.url}`, urlKey(h.url)]))
        m.set(k, [...m.get(k) ?? [], { file, mtime }]);
    } catch {}
  }
  return new Map([...m].map(([k, v]) => [k, v.sort((a, b) => b.mtime - a.mtime).map((x) => x.file)]));
}
function fromIndex(index, url, skip) {
  for (const file of [...index.get(`=${url}`) ?? [], ...index.get(urlKey(url)) ?? []]) {
    const c = readPage(file, url);
    if (c !== null && !skip(c))
      return c;
  }
  return null;
}
var NO_SKIP = () => false;
function makeSavedCopy(env, skip = NO_SKIP) {
  let index = null;
  return (url) => {
    const dir = readableCacheDir(env);
    if (dir === null)
      return null;
    for (const u of [url, url.replace(/#.*$/, "")]) {
      const p = cachePath(env, u);
      const t = p === null ? null : readPage(p, url);
      if (t !== null && !skip(t))
        return t;
    }
    index ??= headerIndex(dir);
    return fromIndex(index, url, skip);
  };
}
function makePinnedLookup(dir, skip = NO_SKIP) {
  let index = null;
  return (url) => {
    index ??= headerIndex(dir);
    return fromIndex(index, url, skip);
  };
}
var PIN_NAME_MAX = 80;
function pinName(url) {
  let s = url;
  try {
    const x = new URL(url);
    s = x.hostname.replace(/^www\./, "") + x.pathname + x.search;
  } catch {}
  const slug = s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, PIN_NAME_MAX).replace(/-+$/, "");
  return slug === "" ? "page" : slug;
}
var PIN_LOCK = ".web-pin.lock";
var PIN_LOCK_WAIT_MS = 5000;
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function codeOf(e) {
  return e?.code;
}
function lockText(path) {
  try {
    return readFileSync3(path, "utf8");
  } catch {
    return null;
  }
}
function deadOwner(text) {
  const m = /^web-pin (\S+) (\d+) \S+\n$/.exec(text);
  if (m === null || m[1] !== hostname())
    return false;
  try {
    process.kill(Number(m[2]), 0);
    return false;
  } catch (e) {
    return codeOf(e) === "ESRCH";
  }
}
function takePinLock(dir, waitMs = PIN_LOCK_WAIT_MS) {
  const path = join5(dir, PIN_LOCK);
  const token = `web-pin ${hostname()} ${process.pid} ${randomBytes(9).toString("hex")}
`;
  const until = Date.now() + waitMs;
  for (;; ) {
    try {
      writeFileSync(path, token, { flag: "wx", mode: 384 });
      return { path, token };
    } catch (e) {
      if (codeOf(e) !== "EEXIST")
        throw e;
    }
    const held = lockText(path);
    if (held !== null && deadOwner(held)) {
      const aside = `${path}.${randomBytes(6).toString("hex")}.stale`;
      try {
        renameSync(path, aside);
        if (lockText(aside) === held)
          unlinkSync2(aside);
        else {
          try {
            linkSync(aside, path);
          } catch {}
          unlinkSync2(aside);
        }
      } catch {}
      continue;
    }
    if (Date.now() > until)
      return null;
    sleepSync(20);
  }
}
function releasePinLock(lock) {
  if (lockText(lock.path) !== lock.token)
    return;
  try {
    unlinkSync2(lock.path);
  } catch {}
}
function pinPage(dir, headerUrl, url, content, opts = {}) {
  let tmp = null;
  let lock = null;
  const link = opts.link ?? linkSync;
  try {
    mkdirSync2(dir, { recursive: true, mode: 448 });
    lock = takePinLock(dir, opts.lockWaitMs);
    if (lock === null)
      return { error: `evidence folder busy (${PIN_LOCK} held)` };
    const base = pinName(url);
    tmp = join5(dir, `.${base}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
    writeFileSync(tmp, content, { flag: "wx", mode: 384 });
    const cite = (name) => ({ pin: `./${basename(dir)}/${name}.md` });
    for (let n = 1;n <= 1000; n++) {
      const name = n === 1 ? base : `${base}-${n}`;
      const target = join5(dir, name + ".md");
      let owner;
      try {
        owner = parseCacheHeader(firstLine(target))?.url ?? null;
      } catch (e) {
        if (codeOf(e) !== "ENOENT")
          continue;
        owner = undefined;
      }
      if (owner === undefined) {
        try {
          link(tmp, target);
        } catch (e) {
          if (codeOf(e) === "EEXIST")
            continue;
          return { error: `cannot install the copy without replacing a file (${codeOf(e) ?? "link failed"}: no hard links in this folder)` };
        }
        return cite(name);
      }
      if (owner !== headerUrl)
        continue;
      renameSync(tmp, target);
      tmp = null;
      return cite(name);
    }
    return { error: "no free name" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (tmp !== null) {
      try {
        unlinkSync2(tmp);
      } catch {}
    }
    if (lock !== null)
      releasePinLock(lock);
  }
}
function pinContent(raw, redact) {
  const nl = raw.indexOf(`
`);
  const head = nl === -1 ? raw : raw.slice(0, nl);
  const portable = head.replace(/^(.*? title="[^"]*") file=.*$/, "$1").replace(/ file=\S*$/, "");
  return redact(portable + (nl === -1 ? "" : raw.slice(nl)));
}
function withPin(deps, r, o, raw) {
  if (!o.pin)
    return r;
  const redact = makeRedactor(deps);
  const content = pinContent(raw, redact);
  const headerUrl = parseCacheFile(content)?.header.url ?? redact(r.url);
  const p = pinPage(o.pin, headerUrl, redact(r.url), content);
  return "pin" in p ? { ...r, pin: p.pin } : { ...r, pinError: p.error };
}
function cleanTitle(t) {
  return t.replace(/\s+/g, " ").replace(/"/g, "'").trim().slice(0, 200);
}
function triedText(tried) {
  return tried.length === 0 ? "-" : tried.map((t) => `${t.route}:${t.outcome === "ok" ? "ok" : t.detail}`).join(",");
}
var WRAPPED_CONTEXT = 100;
var PLAIN_NOTE = "[no regular-expression match; the pattern was read as plain text]";
var WRAPPED_NOTE = "[no line matched; these matches cross line breaks (whitespace joined to one space)]";
var WRAPPED_WINDOW = 3;
function grepWrapped(text, re) {
  const lines = text.split(`
`).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l !== "");
  const flat = lines.join(" ");
  const off = [];
  let at = 0;
  for (const l of lines) {
    off.push(at);
    at += l.length + 1;
  }
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  const spans = [];
  let matches = 0;
  let lastEnd = 0;
  for (let i = 0;i < lines.length; i++) {
    const win = lines.slice(i, i + WRAPPED_WINDOW).join(" ");
    const firstLen = lines[i].length;
    g.lastIndex = Math.max(0, lastEnd - off[i]);
    for (let m = g.exec(win);m !== null && m.index <= firstLen; m = g.exec(win)) {
      if (m[0].length === 0) {
        g.lastIndex++;
        continue;
      }
      matches++;
      const start = off[i] + m.index;
      lastEnd = start + m[0].length;
      const s0 = Math.max(0, start - WRAPPED_CONTEXT);
      const e0 = Math.min(flat.length, lastEnd + WRAPPED_CONTEXT);
      const last = spans[spans.length - 1];
      if (last && s0 <= last[1])
        last[1] = Math.max(last[1], e0);
      else
        spans.push([s0, e0]);
    }
  }
  if (matches === 0)
    return { out: "", matches: 0 };
  return { out: [WRAPPED_NOTE, spans.map(([s0, e0]) => flat.slice(s0, e0).trim()).join(`
--
`)].join(`
`), matches };
}
function grepByLine(text, re) {
  const lines = text.split(`
`);
  const hit = [];
  lines.forEach((l, i) => {
    re.lastIndex = 0;
    if (re.test(l))
      hit.push(i);
  });
  if (hit.length === 0)
    return { out: "", matches: 0 };
  const keep = new Set;
  for (const i of hit)
    for (let k = Math.max(0, i - 2);k <= Math.min(lines.length - 1, i + 2); k++)
      keep.add(k);
  const idx = [...keep].sort((a, b) => a - b);
  const parts = [];
  let prev = -2;
  for (const i of idx) {
    if (prev !== -2 && i !== prev + 1)
      parts.push("--");
    parts.push(lines[i]);
    prev = i;
  }
  return { out: parts.join(`
`), matches: hit.length };
}
function grepBoth(text, re) {
  const r = grepByLine(text, re);
  return r.matches > 0 ? r : grepWrapped(text, re);
}
function grepPage(text, g) {
  const escaped = g.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (g.re !== null) {
    const r = grepBoth(text, g.re);
    if (r.matches > 0 || escaped === g.text)
      return r;
  }
  const plain = grepBoth(text, new RegExp(escaped, "i"));
  if (plain.matches === 0)
    return plain;
  return { out: PLAIN_NOTE + `
` + plain.out, matches: plain.matches };
}
function writeCache(deps, file, content) {
  const dir = usableCacheDir(deps.env);
  if (file === null || dir === null)
    return false;
  const tmp = `${file}.${deps.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(tmp, content, { flag: "wx", mode: 384 });
    renameSync(tmp, file);
    return true;
  } catch {
    try {
      unlinkSync2(tmp);
    } catch {}
    return false;
  }
}
function shape2(url, status, via, wait, tried, page, file, o) {
  const total = page.text.length;
  if (o.grep) {
    const g = grepPage(page.text, o.grep);
    const cutGrep = !o.full && g.out.length > o.maxChars;
    const shown = cutGrep ? g.out.slice(0, o.maxChars) : g.out;
    return { url, status, via, tried, chars: shown.length, total, truncated: cutGrep, title: cleanTitle(page.title), file, wait, matches: g.matches, text: shown, reason: null };
  }
  const cut = !o.full && total > o.maxChars;
  const text = cut ? page.text.slice(0, o.maxChars) : page.text;
  return { url, status, via, tried, chars: text.length, total, truncated: cut, title: cleanTitle(page.title), file, wait, matches: null, text, reason: null };
}
async function fetchOne(deps, rawUrl, o) {
  const url = new URL(rawUrl);
  const file = cachePath(deps.env, rawUrl);
  if (!o.noCache) {
    const hit = file === null ? null : readCache(deps, file, rawUrl);
    const fits = hit !== null && (o.wait === null || hit.wait !== null && hit.wait >= o.wait);
    if (hit && fits) {
      const redact = makeRedactor(deps);
      const r = shape2(rawUrl, "ok", `cache(${hit.via})`, hit.wait, [], { text: redact(hit.text), title: redact(hit.title) }, file, o);
      return withPin(deps, r, o, hit.raw);
    }
  }
  const plan = planRun(deps, url, o.wait);
  const routes = plan.routes;
  const run = await runRoutes(deps, rawUrl, routes, o.wait, o.noCache);
  if (run.status !== "ok" || run.page === null || run.via === null) {
    const reason = anyRunnable(deps, routes) ? null : o.wait !== null ? "wait-needs-firecrawl-or-browser" : isPdf(url) ? "pdf-needs-firecrawl-or-tinyfish" : null;
    return { url: rawUrl, status: run.status, via: null, tried: run.tried, skipped: plan.skipped, chars: 0, total: 0, truncated: false, title: "", file: null, wait: o.wait, matches: null, text: "", reason };
  }
  const redact = makeRedactor(deps);
  const page = { text: redact(run.page.text), title: redact(run.page.title) };
  const total = page.text.length;
  const header = redact(`# web fetch status=ok url=${rawUrl.replace(/\s/g, encodeURIComponent)} via=${run.via}${waitField(o.wait)} tried=${triedText(run.tried)} chars=${total}/${total} truncated=no title="${cleanTitle(page.title)}" file=${file}`);
  const written = writeCache(deps, file, `${header}
${page.text}`);
  const r = { ...shape2(rawUrl, "ok", run.via, o.wait, run.tried, page, written ? file : null, o), skipped: plan.skipped };
  return withPin(deps, r, o, `${header}
${page.text}`);
}
function waitField(wait) {
  return wait === null ? "" : ` wait=${wait}`;
}
function skippedField(r) {
  const n = r.skipped?.length ?? 0;
  return n > 0 ? ` skipped=${n}` : "";
}
function pinField(r) {
  if (r.pin !== undefined)
    return ` pin=${r.pin}`;
  if (r.pinError !== undefined)
    return ` pin-error="${r.pinError.replace(/"/g, "'").replace(/\s+/g, " ")}"`;
  return "";
}
function headerLine(r) {
  if (r.status !== "ok") {
    return `# web fetch status=${r.status} url=${r.url}${waitField(r.wait)} tried=${triedText(r.tried)}${skippedField(r)}${r.reason ? ` reason=${r.reason}` : ""}`;
  }
  const matches = r.matches === null ? "" : ` matches=${r.matches}`;
  const file = r.file === null ? "" : ` file=${r.file}`;
  return `# web fetch status=ok url=${r.url} via=${r.via}${waitField(r.wait)} tried=${triedText(r.tried)}${skippedField(r)} chars=${r.chars}/${r.total} truncated=${r.truncated ? "yes" : "no"}${matches} title="${r.title}"${file}${pinField(r)}`;
}
function renderText(r) {
  const lines = [headerLine(r)];
  if (r.status === "blocked")
    lines.push("Only the routes in tried= ran; providers counted in skipped= and routes after a deadline did not. Read the source by a second, independent route, or record it as blocked with the tried list.");
  if (r.status === "ok") {
    if (r.text.length > 0)
      lines.push(r.text);
    if (r.truncated && r.matches !== null) {
      lines.push(`[showing the first ${r.chars} characters of ${r.matches} matches. Narrow the pattern${r.file === null ? "" : ", or read the file above"}.]`);
    } else if (r.truncated) {
      lines.push(r.file === null ? `[cut at ${r.chars} of ${r.total} characters. The cache could not be written; use --full or --grep.]` : `[cut at ${r.chars} of ${r.total} characters. The whole page is in the file above; read it there or use --grep.]`);
    }
  }
  return lines.join(`
`);
}
async function fetchAll(deps, urls, o, onResult) {
  const results = new Array(urls.length);
  let next = 0;
  let printed = 0;
  const flush = () => {
    while (printed < urls.length && results[printed] !== undefined) {
      onResult(results[printed], printed);
      printed++;
    }
  };
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      try {
        results[i] = await fetchOne(deps, urls[i], o);
      } catch {
        results[i] = { url: urls[i], status: "failed", via: null, tried: [], chars: 0, total: 0, truncated: false, title: "", file: null, wait: o.wait, matches: null, text: "", reason: "internal-error" };
      }
      flush();
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, urls.length) }, worker));
  return results;
}

// src/web/search.ts
var NO_PROVIDER_MESSAGE = "web search: no search provider configured. Set EXA_API_KEY or TINYFISH_API_KEY (TinyFish search is free: https://agent.tinyfish.ai/api-keys), install the monid CLI, or list providers in the settings file (web providers prints its path).";
function searchPlan(deps, kind = null) {
  return orderFor(loaded(deps), "search", kind).filter((p) => canDo(deps, p, "search"));
}
function searchOrder(deps, kind = null) {
  return searchPlan(deps, kind).filter((p) => missing(deps, p, "search") === null);
}
var SITE_FILTERING = ["exa", "tinyfish", "firecrawl", "monid"];
function datesHonoured(deps, p) {
  const t = entryOf(deps, p)?.type;
  return t === "exa" || t === "semanticscholar" || t === "openalex";
}
async function runSearch(deps, q, forced, onWarn, kind = null) {
  const order = forced ? [forced] : searchPlan(deps, kind);
  const tried = [];
  const skipped = [];
  const exhausted = new Set;
  const warnings = [];
  const redact = makeRedactor(deps);
  const answered = (p, hits) => ({
    provider: p,
    tried,
    results: hits.slice(0, q.n).map((h) => ({ title: redact(h.title), url: redact(h.url), date: h.date, snippet: redact(h.snippet) })),
    requested: q.n,
    sinceIgnored: q.since !== null && !datesHonoured(deps, p),
    untilIgnored: q.until !== null && !datesHonoured(deps, p),
    warnings,
    skipped
  });
  let zeroAt = -1;
  const eligible = (x) => !exhausted.has(serviceId(deps, x)) && missing(deps, x, "search") === null;
  for (let i = 0;i < order.length; i++) {
    const p = order[i];
    if (exhausted.has(serviceId(deps, p))) {
      tried.push({ provider: p, http: "same-service" });
      continue;
    }
    const why = missing(deps, p, "search");
    if (why !== null) {
      skipped.push(p);
      continue;
    }
    let r;
    try {
      r = await searchWith(deps, p, q);
    } catch {
      r = { kind: "skip", http: "provider-exception" };
    }
    if (r.kind === "hits" && q.domains.length > 0 && !SITE_FILTERING.includes(entryOf(deps, p)?.type ?? "")) {
      const hosts = q.domains.map((d) => d.toLowerCase());
      r = { kind: "hits", hits: r.hits.filter((h) => {
        try {
          const host = new URL(h.url).hostname.toLowerCase();
          return hosts.some((d) => host === d || host.endsWith(`.${d}`));
        } catch {
          return false;
        }
      }) };
    }
    if (r.kind === "skip" && r.waitMs !== undefined) {
      const ms = r.waitMs;
      if (ms > 0 && i + 1 < order.length)
        await (deps.sleep ? deps.sleep(ms) : new Promise((res) => setTimeout(res, ms)));
    }
    if (r.kind === "hits" && (r.hits.length > 0 || forced !== null))
      return answered(p, r.hits);
    const zero = r.kind === "hits";
    const http = r.kind === "skip" ? r.http : "0";
    tried.push({ provider: p, http });
    if (/^(401|402|429|timeout)$/.test(http))
      exhausted.add(serviceId(deps, p));
    if (zero)
      zeroAt = tried.length - 1;
    const next = order.slice(i + 1).find(eligible);
    if (next !== undefined || !zero) {
      const line = `WARN provider=${p} ${zero ? "results=0" : `http=${http}`} trying=${next ?? "none"}`;
      warnings.push(line);
      onWarn(line);
    }
  }
  if (zeroAt !== -1) {
    const [z] = tried.splice(zeroAt, 1);
    return answered(z.provider, []);
  }
  return { provider: null, tried, skipped, results: [], requested: q.n, sinceIgnored: false, untilIgnored: false, warnings };
}
function oneLine(s, max) {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`;
}
function shapeHit(h) {
  return { title: oneLine(h.title, 300) || "no title", url: h.url, date: h.date, snippet: oneLine(h.snippet, 300) };
}
function lastLine(r) {
  const tried = r.tried.length === 0 ? "-" : r.tried.map((t) => `${t.provider}:${t.http}`).join(",");
  return `# web search provider=${r.provider ?? "none"} results=${r.results.length}/${r.requested} tried=${tried}${r.skipped.length > 0 ? ` skipped=${r.skipped.length}` : ""}${r.sinceIgnored ? " since=ignored" : ""}${r.untilIgnored ? " until=ignored" : ""}`;
}
function renderSearch(r) {
  const blocks = r.results.map((raw, i) => {
    const h = shapeHit(raw);
    return `${i + 1}. ${h.title}
   ${h.url}
   ${h.date ?? "no date"}
   ${h.snippet}`;
  });
  return [...blocks, lastLine(r)].join(`
`);
}

// src/web/cli.ts
var FETCH_PRINT_DEFAULT = 4000;

class UsageError extends Error {
}
var USAGE = `usage:
  web search "<query>" [-n N] [--domain D]... [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--kind papers|x] [--provider NAME] [--profile P] [--json]
  web fetch <url>... [--max-chars N] [--grep PATTERN] [--full] [--no-cache] [--wait MS] [--pin DIR] [--profile P] [--json]
  web retraction <doi>... [--json]
  web providers [--profile P] [--json]
  web check <report.md>... [--json]`;
var ACCEPTED = {
  search: ["-n", "--domain", "--since", "--until", "--provider", "--kind", "--profile", "--json"],
  fetch: ["--max-chars", "--grep", "--full", "--no-cache", "--wait", "--pin", "--profile", "--json"],
  retraction: ["--json"],
  providers: ["--profile", "--json"],
  check: ["--json"]
};
var TAKES_VALUE = new Set(["-n", "--domain", "--since", "--until", "--provider", "--kind", "--profile", "--max-chars", "--grep", "--wait", "--pin"]);
function parse(sub, args) {
  const accepted = ACCEPTED[sub];
  const positional = [];
  const opts = new Map;
  for (let i = 0;i < args.length; i++) {
    const a = args[i];
    if (a === "--") {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (a.startsWith("-") && a.length > 1) {
      let name = a;
      let value;
      const eq = a.indexOf("=");
      if (a.startsWith("--") && eq !== -1) {
        name = a.slice(0, eq);
        value = a.slice(eq + 1);
      }
      if (!accepted.includes(name))
        throw new UsageError(`web ${sub}: unknown option ${name}. Accepted: ${accepted.join(" ")}`);
      if (TAKES_VALUE.has(name)) {
        if (value === undefined) {
          value = args[++i];
          if (value === undefined)
            throw new UsageError(`web ${sub}: option ${name} needs a value`);
        }
      } else if (value !== undefined) {
        throw new UsageError(`web ${sub}: option ${name} takes no value`);
      } else
        value = "";
      opts.set(name, [...opts.get(name) ?? [], value]);
      continue;
    }
    positional.push(a);
  }
  return { positional, opts };
}
function one(p, sub, name) {
  const v = p.opts.get(name);
  if (!v)
    return;
  if (v.length > 1)
    throw new UsageError(`web ${sub}: option ${name} given more than once`);
  return v[0];
}
function intIn(sub, name, v, min, max) {
  if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max) {
    throw new UsageError(`web ${sub}: ${name} must be a whole number from ${min} to ${max}, got "${v}"`);
  }
  return Number(v);
}
function dateOpt(p, name) {
  const v = one(p, "search", name) ?? null;
  if (v !== null && !isIsoDay(v)) {
    throw new UsageError(`web search: ${name} must be YYYY-MM-DD, got "${v}"`);
  }
  return v;
}
async function cmdSearch(deps, io, p) {
  const kindRaw = one(p, "search", "--kind");
  if (kindRaw !== undefined && !KINDS.includes(kindRaw) || kindRaw === "pdf") {
    throw new UsageError(`web search: --kind must be papers or x, got "${kindRaw}"`);
  }
  const kind = kindRaw ?? null;
  if (p.positional.length !== 1 || p.positional[0].trim() === "")
    throw new UsageError("web search: give exactly one query in quotes");
  if (holdsKey(deps, p.positional[0]))
    throw new UsageError("web search: the query holds a key value; remove it (the query is sent to the search provider)");
  const nRaw = one(p, "search", "-n");
  const n = nRaw === undefined ? 5 : intIn("search", "-n", nRaw, 1, 20);
  const since = dateOpt(p, "--since");
  const until = dateOpt(p, "--until");
  if (since !== null && until !== null && until < since) {
    throw new UsageError(`web search: --until ${until} is earlier than --since ${since}`);
  }
  const providerRaw = one(p, "search", "--provider");
  let forced = null;
  if (providerRaw !== undefined) {
    const names = Object.keys(loaded(deps).settings.providers).filter((n) => canDo(deps, n, "search"));
    if (!names.includes(providerRaw)) {
      throw new UsageError(`web search: --provider must be one of ${names.join(", ")}, got "${providerRaw}"`);
    }
    forced = providerRaw;
  }
  const domains = p.opts.get("--domain") ?? [];
  for (const d of domains)
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d))
      throw new UsageError(`web search: --domain must be a host name, got "${d}"`);
  const json = p.opts.has("--json");
  if (forced !== null && missing(deps, forced, "search") !== null) {
    io.err(`web search: --provider ${forced} is not configured (${missingText(deps, forced, "search")})`);
    return 1;
  }
  if (forced === null && searchOrder(deps, kind).length === 0) {
    io.err(NO_PROVIDER_MESSAGE);
    return 1;
  }
  const r = await runSearch(deps, { query: p.positional[0], n, domains, since, until }, forced, (w) => {
    if (!json)
      io.out(w);
  }, kind);
  if (json) {
    io.json({
      provider: r.provider,
      tried: r.tried,
      skipped: r.skipped,
      requested: r.requested,
      since: since === null ? null : r.sinceIgnored ? "ignored" : since,
      until: until === null ? null : r.untilIgnored ? "ignored" : until,
      warnings: r.warnings,
      results: r.results.map(shapeHit)
    });
  } else {
    io.out(renderSearch(r));
  }
  return r.provider === null ? 1 : 0;
}
async function cmdFetch(deps, io, p) {
  if (p.positional.length === 0)
    throw new UsageError("web fetch: give at least one URL");
  for (const [i, u] of p.positional.entries()) {
    let x = null;
    try {
      x = new URL(u);
    } catch {
      x = null;
    }
    if (x === null || x.protocol !== "http:" && x.protocol !== "https:")
      throw new UsageError(`web fetch: URL ${i + 1} is not an http(s) URL`);
    if (x.username !== "" || x.password !== "" || /^[a-z][a-z0-9+.-]*:\/*[^/?#]*@/i.test(u.trim())) {
      throw new UsageError(`web fetch: URL ${i + 1} holds a user name or password (user:pass@host); remove it: URLs go to remote readers as written`);
    }
    if (holdsKey(deps, u))
      throw new UsageError(`web fetch: URL ${i + 1} holds a key value; remove it: URLs go to remote readers as written`);
  }
  const maxRaw = one(p, "fetch", "--max-chars");
  const grepRaw = one(p, "fetch", "--grep");
  const waitRaw = one(p, "fetch", "--wait");
  const pinRaw = one(p, "fetch", "--pin");
  if (pinRaw !== undefined && pinRaw.trim() === "")
    throw new UsageError("web fetch: --pin needs the evidence folder");
  let grep = null;
  if (grepRaw !== undefined) {
    let re;
    try {
      re = new RegExp(grepRaw, "i");
    } catch {
      re = null;
    }
    grep = { text: grepRaw, re };
  }
  const o = {
    maxChars: maxRaw === undefined ? FETCH_PRINT_DEFAULT : intIn("fetch", "--max-chars", maxRaw, 1, 1e8),
    full: p.opts.has("--full"),
    grep,
    noCache: p.opts.has("--no-cache"),
    wait: waitRaw === undefined ? null : intIn("fetch", "--wait", waitRaw, 1, 30000),
    pin: pinRaw === undefined ? null : resolve(pinRaw)
  };
  const json = p.opts.has("--json");
  const results = await fetchAll(deps, p.positional, o, (r) => {
    if (!json)
      io.out(renderText(r));
  });
  if (json) {
    io.json({
      results: results.map((r) => ({
        url: r.url,
        status: r.status,
        via: r.via,
        tried: r.tried,
        skipped: r.skipped ?? [],
        chars: r.chars,
        total: r.total,
        truncated: r.truncated,
        title: r.title,
        file: r.file,
        wait: r.wait,
        matches: r.matches,
        text: r.text,
        reason: r.reason,
        pin: r.pin ?? null,
        pinError: r.pinError ?? null
      }))
    });
  }
  return results.every((r) => r.status === "ok") ? 0 : 1;
}
function missingText(deps, name, job) {
  const e = entryOf(deps, name);
  const why = missing(deps, name, job);
  if (!e || why === null)
    return "ready";
  if (why === "off")
    return "turned off in the settings";
  if (why === "no-key")
    return `no key: ${e.keys.length === 0 ? "none listed" : e.keys.map((k) => k.startsWith("$") ? `${k} not set` : "literal key empty").join(", ")}`;
  if (e.type === "monid" || e.type === "monid-tinyfish")
    return "monid CLI not on PATH (npm i -g @monid-ai/cli, then add a key with monid keys)";
  if (e.type === "scrapling")
    return `${e.fetch?.[0] ?? "scrapling"} not on PATH (pip install "scrapling[fetchers,rag]")`;
  if (e.type === "browser")
    return "agent-browser not on PATH";
  if (e.type === "bird")
    return "bird not on PATH";
  if (e.type === "browse-x")
    return "bun or the browse-x script (BROWSE_X_SCRIPT) not found";
  if (e.type === "alphaxiv")
    return "bash or the alphaxiv script (ALPHAXIV_SCRIPT, else skills/research/scripts/alphaxiv.sh) not found";
  const prog = job === "search" ? e.search?.[0] : job === "fetch" ? e.fetch?.[0] : (e.fetch ?? e.search)?.[0];
  return `${prog ?? "?"} not on PATH`;
}
function keyText(deps, name) {
  const e = entryOf(deps, name);
  if (!e || e.keys.length === 0)
    return "";
  const n = keysOf(deps, name).length;
  const literal = e.keys.some((k) => !k.startsWith("$"));
  return `${n} key${n === 1 ? "" : "s"}${n > 1 ? " (taken in turn)" : ""}${literal ? " (literal key in the file: prefer a $VAR reference)" : ""}`;
}
function cmdProviders(deps, io, p) {
  if (p.positional.length > 0)
    throw new UsageError(`web providers: takes no arguments, got "${p.positional[0]}"`);
  const l = loaded(deps);
  const names = Object.keys(l.settings.providers);
  const rows = names.map((name) => {
    const e = l.settings.providers[name];
    const jobList = ["search", "fetch"].filter((j) => canDo(deps, name, j));
    const ready = jobList.filter((j) => missing(deps, name, j) === null);
    const firstJob = jobList[0];
    const why = jobList.length === 0 ? missing(deps, name) : ready.length > 0 ? null : missing(deps, name, firstJob);
    const partial = ready.length > 0 && ready.length < jobList.length ? ` (${ready.join(", ")} only: ${missingText(deps, name, jobList.find((j) => !ready.includes(j)))})` : "";
    const jobs = [...jobList, ...e.type === "crossref" ? ["retraction"] : []].join(", ");
    const keyInfo = keyText(deps, name);
    const status = why === null ? e.type.startsWith("monid") ? "CLI present; active account not checked (Monid bills the CLI's active key)" : keyInfo || "ready" : `${missingText(deps, name, firstJob)}${keyInfo ? `; ${keyInfo}` : ""}`;
    return { name, type: e.type, configured: why === null, ready, missing: why, why: status + partial, serves: jobs };
  });
  const searchO = searchPlan(deps);
  const sample = (u) => planRoutes(deps, new URL(u), null);
  const kinds = Object.fromEntries(KINDS.map((k) => [k, { search: orderFor(l, "search", k), fetch: orderFor(l, "fetch", k) }]));
  const fOrder = ["cache", ...sample("https://example.org/page")];
  const mark = (job) => (n) => n === "cache" || n === "plain" || n === "plain-html" || n.endsWith("-stealth") || missing(deps, n, job) === null ? n : `(${n}: ${missing(deps, n, job)})`;
  if (p.opts.has("--json")) {
    io.json({ settings: { path: l.path, found: l.found, profile: l.profile }, providers: rows, searchOrder: searchO, fetchOrder: fOrder, kinds });
    return 0;
  }
  io.out(`settings: ${l.path ?? "no config folder"} (${l.found ? "found" : "not found: defaults apply"}), profile ${l.profile}`);
  for (const r of rows)
    io.out(`${r.name.padEnd(16)} ${(r.configured ? "ready" : "not set up").padEnd(11)} ${r.serves.padEnd(15)} ${r.why}`);
  io.out(`search order: ${searchO.map(mark("search")).join(" > ") || "none"}`);
  io.out(`fetch order: ${fOrder.map(mark("fetch")).join(" > ")}`);
  for (const k of KINDS) {
    const o = kinds[k];
    io.out(`kind ${k}: ${k === "pdf" ? "" : `search ${o.search.map(mark("search")).join(" > ")}; `}fetch ${o.fetch.map(mark("fetch")).join(" > ")}`);
  }
  const missingNames = rows.filter((r) => !r.configured).map((r) => r.name);
  io.out(`missing: ${missingNames.length === 0 ? "none" : missingNames.join(", ")}`);
  return 0;
}
async function cmdRetraction(deps, io, p) {
  if (p.positional.length === 0)
    throw new UsageError("web retraction: give at least one DOI");
  const why = missing(deps, "crossref");
  if (why !== null) {
    io.err(`web retraction: crossref is not set up (${why})`);
    return 1;
  }
  const out = [];
  for (const [i, doi] of p.positional.entries()) {
    const r = await checkRetraction(deps, doi);
    out.push(r);
    if (r.waitMs && i + 1 < p.positional.length) {
      const ms = r.waitMs;
      if (ms > 0)
        await (deps.sleep ? deps.sleep(ms) : new Promise((res) => setTimeout(res, ms)));
    }
    if (!p.opts.has("--json"))
      io.out(`# web retraction doi=${r.doi} status=${r.status} ${r.detail}`);
  }
  if (p.opts.has("--json"))
    io.json({ results: out });
  return out.every((r) => r.status !== "error") ? 0 : 1;
}
function readOpened(file) {
  try {
    const fd = openSync3(file, "r");
    try {
      const st = fstatSync2(fd);
      return { text: readFileSync4(fd, "utf8"), dev: st.dev, ino: st.ino };
    } finally {
      closeSync3(fd);
    }
  } catch {
    return null;
  }
}
function savedPages(env, reportFile, reportId) {
  const self2 = resolve(reportFile);
  const isSelf = (c) => reportId !== null && c.dev === reportId.dev && c.ino === reportId.ino;
  let sawSelf = false;
  const skip = (c) => {
    if (!isSelf(c))
      return false;
    sawSelf = true;
    return true;
  };
  const urls = makeSavedCopy(env, skip);
  const refused = { refused: "a report cannot be its own source" };
  const stem = basename2(self2).replace(/\.md$/i, "").replace(/(?:\.evidence)?$/, ".evidence");
  const pinned = [...new Set([stem, basename2(self2) + ".evidence"])].map((d) => makePinnedLookup(join6(dirname(self2), d), skip));
  const local = (path) => {
    if (path === self2)
      return refused;
    const c = readOpened(path);
    return c === null ? null : isSelf(c) ? refused : c.text;
  };
  return (src) => {
    if (/^https?:\/\//i.test(src)) {
      sawSelf = false;
      for (const p of pinned) {
        const c = p(src);
        if (c !== null)
          return c.text;
      }
      const c = urls(src);
      return c !== null ? c.text : sawSelf ? refused : null;
    }
    const path = src.startsWith("~/") ? join6(env.HOME ?? "~", src.slice(2)) : resolve(dirname(self2), src);
    const t = local(path);
    if (t !== null || !/%[0-9a-f]{2}/i.test(path))
      return t;
    let decoded;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      return null;
    }
    return local(decoded);
  };
}
function cmdCheck(deps, io, p) {
  if (p.positional.length === 0)
    throw new UsageError("web check: give at least one report file");
  const json = p.opts.has("--json");
  const reports = [];
  for (const file of p.positional) {
    let text;
    let reportId = null;
    try {
      const fd = openSync3(file, "r");
      try {
        const st = fstatSync2(fd);
        reportId = { dev: st.dev, ino: st.ino };
        text = readFileSync4(fd, "utf8");
      } finally {
        closeSync3(fd);
      }
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      reports.push({ file, open: 0, brief: null, rows: 0, quotes: { found: 0, total: 0 }, items: [], error: reason });
      if (!json)
        io.out(`# web check file=${file} error="${reason.replace(/"/g, "'")}"`);
      continue;
    }
    let written = deps.now();
    try {
      written = statSync3(file).mtimeMs;
    } catch {}
    const d = new Date(written);
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const r = checkReport(text, savedPages(deps.env, file, reportId), { today, mask: makeRedactor(deps) });
    reports.push({ file, open: r.open.length, brief: r.brief, rows: r.rows, quotes: r.quotes, items: r.open, error: null });
    if (!json)
      io.out(renderCheck(file, r));
  }
  const message = closingText(reports.flatMap((r) => r.items));
  if (json)
    io.json({ reports, message });
  else if (message !== null)
    io.out(message);
  return reports.every((r) => r.error === null && r.open === 0) ? 0 : 1;
}
var SUBCOMMANDS = ["search", "fetch", "retraction", "providers", "check"];
function redactDeep(v, redact) {
  if (typeof v === "string")
    return redact(v);
  if (Array.isArray(v))
    return v.map((x) => redactDeep(x, redact));
  if (v !== null && typeof v === "object")
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactDeep(x, redact)]));
  return v;
}
async function main(deps0, argv, rawIo) {
  const [sub, ...rest] = argv;
  const early = makeEnvRedactor(deps0.env);
  if (!SUBCOMMANDS.includes(sub ?? "")) {
    rawIo.err(early(sub === undefined ? "web: give a subcommand. Accepted: search fetch retraction providers check" : `web: unknown subcommand "${sub}". Accepted: search fetch retraction providers check`));
    rawIo.err(USAGE);
    return 2;
  }
  let p;
  try {
    p = parse(sub, rest);
  } catch (e) {
    if (!(e instanceof UsageError))
      throw e;
    rawIo.err(early(e.message));
    rawIo.err(USAGE);
    return 2;
  }
  const flags = p.opts.get("--profile");
  if (flags && flags.length > 1) {
    rawIo.err(`web ${sub}: option --profile given more than once`);
    return 2;
  }
  let deps = deps0;
  if (!deps.settings || flags) {
    try {
      deps = { ...deps, settings: loadSettings(deps.env, flags?.[0] ?? null) };
    } catch (e) {
      if (!(e instanceof SettingsError))
        throw e;
      if (sub !== "check") {
        rawIo.err(early(e.message));
        return 2;
      }
      rawIo.err(early(`web check: ${e.message}; settings ignored for this check`));
      deps = { ...deps, settings: { settings: defaultSettings(), path: null, found: false, profile: "research" } };
    }
  }
  const redact = makeRedactor(deps);
  const secrets = secretVars(deps);
  const exec0 = deps.exec;
  deps = { ...deps, exec: (program, args, timeoutMs, signal) => exec0(program, args, timeoutMs, signal, secrets) };
  const io = {
    out: (s) => rawIo.out(redact(s)),
    err: (s) => rawIo.err(redact(s)),
    json: (v) => rawIo.out(JSON.stringify(redactDeep(v, redact)))
  };
  try {
    switch (sub) {
      case "search":
        return await cmdSearch(deps, io, p);
      case "fetch":
        return await cmdFetch(deps, io, p);
      case "providers":
        return cmdProviders(deps, io, p);
      case "retraction":
        return await cmdRetraction(deps, io, p);
      default:
        return cmdCheck(deps, io, p);
    }
  } catch (e) {
    if (e instanceof SettingsError) {
      io.err(e.message);
      return 2;
    }
    if (e instanceof UsageError) {
      io.err(e.message);
      io.err(USAGE);
      return 2;
    }
    io.err(`web: internal error: ${e instanceof Error ? e.message : String(e)}`.split(`
`)[0]);
    return 1;
  }
}

// src/web/main.ts
var PLATFORM = process.platform;
function which(program) {
  return resolveProgram(program, process.env, PLATFORM, fileExists(PLATFORM)) !== null;
}
function exec(program, args, timeoutMs, signal, secrets = BUILTIN_KEY_VARS) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ code: null, stdout: "", stderr: "", timedOut: true });
      return;
    }
    const plan = spawnPlan(program, args, process.env, PLATFORM, fileExists(PLATFORM));
    if ("refuse" in plan) {
      resolve({ code: null, stdout: "", stderr: plan.refuse, timedOut: false });
      return;
    }
    const child = spawn(plan.file, plan.args, { stdio: ["ignore", "pipe", "pipe"], env: childEnv(process.env, [...BUILTIN_KEY_VARS, ...secrets], PLATFORM), shell: false, windowsHide: true });
    const onAbort = () => {
      timedOut = true;
      child.kill("SIGKILL");
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (d) => stdout += d.toString("utf8"));
    child.stderr.on("data", (d) => stderr += d.toString("utf8"));
    child.on("error", () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve({ code: null, stdout, stderr, timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}
var deps = {
  alphaxivDefault: join7(dirname2(fileURLToPath(import.meta.url)), "..", "..", "research", "scripts", "alphaxiv.sh"),
  http: fetch,
  env: process.env,
  which,
  exec,
  random: Math.random,
  now: Date.now,
  pid: process.pid,
  searchTimeoutMs: 30000,
  fetchTimeoutMs: 60000,
  urlTimeoutMs: 150000
};
function pipeWriter(stream) {
  let closed = false;
  const isPipe = (e) => e?.code === "EPIPE";
  stream.on("error", (e) => {
    if (isPipe(e))
      closed = true;
    else
      throw e;
  });
  return (s) => {
    if (closed)
      return;
    try {
      stream.write(`${s}
`);
    } catch (e) {
      if (isPipe(e))
        closed = true;
      else
        throw e;
    }
  };
}
var code = await main(deps, process.argv.slice(2), {
  out: pipeWriter(process.stdout),
  err: pipeWriter(process.stderr)
});
process.exitCode = code;
