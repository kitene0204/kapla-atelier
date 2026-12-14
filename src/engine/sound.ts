/**
 * Web Audio API 기반 원목 카프라 효과음 합성기
 * 외부 오디오 파일 없이 소나무 블록끼리 부딪히는 "딱!", "따닥!" 소리를 실시간 생성합니다.
 */

class WoodSoundSynthesizer {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastImpactTime = 0;
  private activeVoices = 0;
  private readonly maxVoices = 10;

  /**
   * 사용자 클릭/터치 시 AudioContext를 깨웁니다. (브라우저 자동재생 정책 준수)
   */
  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * 블록 충돌 세기(intensity: 0 ~ 1)에 따라 맑고 둔탁한 나무 타격음을 재생합니다.
   * 무너질 때 소리가 너무 시끄럽게 겹치지 않도록 쓰로틀링과 동시 발음 제한을 둡니다.
   */
  public playWoodImpact(intensity: number): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (this.activeVoices >= this.maxVoices) return;

    const nowMs = performance.now();
    if (nowMs - this.lastImpactTime < 28) return;
    this.lastImpactTime = nowMs;

    const clamped = Math.max(0.08, Math.min(1, intensity));
    const now = this.ctx.currentTime;

    this.activeVoices++;

    // 나무 공명음 1 (기본 목재 톤: 420~720Hz)
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const baseFreq = 460 + Math.random() * 240;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.15, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.045);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq * 1.4, now);
    filter.Q.setValueAtTime(4.2, now);

    const volume = 0.04 + clamped * 0.22;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };

    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** 블록을 내려놓을 때 나는 기분 좋은 나무 소리 */
  public playPlaceSound(): void {
    this.unlock();
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.05);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** 🧲 자석 정렬로 "착" 붙을 때 나는 아주 짧은 딸깍 소리 */
  public playSnapClick(): void {
    this.unlock();
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    // 높은 음에서 아주 빠르게 떨어지는 소리 = 작은 자석이 붙는 느낌
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.025);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  /** 블록을 뺄 때 나는 가벼운 소리 */
  public playRemoveSound(): void {
    this.unlock();
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** 나무 구슬을 던질 때 나는 경쾌한 발사음 */
  public playMarbleSound(): void {
    this.unlock();
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }
}

export const woodSound = new WoodSoundSynthesizer();
