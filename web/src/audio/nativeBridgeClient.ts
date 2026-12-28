export class NativeBridgeClient {
  private ws: WebSocket | null = null;
  private connected = false;
  private onStatus?: (connected: boolean, info?: string) => void;

  constructor(onStatus?: (connected: boolean, info?: string) => void) {
    this.onStatus = onStatus;
  }

  public get isConnected(): boolean {
    return this.connected;
  }

  public connect(url = 'ws://127.0.0.1:9001'): void {
    this.disconnect();
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.onStatus?.(true, 'Connected to ws://127.0.0.1:9001');
    };

    ws.onmessage = (e) => {
      if (typeof e.data === 'string') {
        this.onStatus?.(true, e.data);
      }
    };

    ws.onerror = () => {
      this.connected = false;
      this.onStatus?.(false, 'Bridge connection failed (is sobin_dj_bridge running?)');
    };

    ws.onclose = () => {
      this.connected = false;
      this.onStatus?.(false);
    };
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  public sendControl(cmd: number, deckId: number, iVal: number, fVal: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'control',
        cmd,
        deck_id: deckId,
        i_val: iVal,
        f_val: fVal,
      })
    );
  }
}
