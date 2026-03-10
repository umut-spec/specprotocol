/**
 * Weather Manager (Core)
 * 
 * Tracks weather state: clear, rain, thunder.
 */

import { TypedEventEmitter } from './utils/events.js';

export interface WeatherEvents {
    'rain': (isRaining: boolean) => void;
    'thundering': (isThundering: boolean) => void;
    'weatherChange': (weather: WeatherState) => void;
}

export type WeatherState = 'clear' | 'rain' | 'thunder';

export class Weather extends TypedEventEmitter<WeatherEvents> {
    private _isRaining: boolean = false;
    private _rainLevel: number = 0;
    private _thunderLevel: number = 0;

    constructor() {
        super();
    }

    /** Whether it's currently raining */
    get isRaining(): boolean { return this._isRaining; }

    /** Whether it's currently thundering */
    get isThundering(): boolean { return this._thunderLevel > 0; }

    /** Rain intensity (0.0 to 1.0) */
    get rainLevel(): number { return this._rainLevel; }

    /** Thunder intensity (0.0 to 1.0) */
    get thunderLevel(): number { return this._thunderLevel; }

    /** Current weather state */
    get state(): WeatherState {
        if (this._thunderLevel > 0) return 'thunder';
        if (this._isRaining) return 'rain';
        return 'clear';
    }

    /** Handle game event for weather */
    handleGameEvent(event: number, value: number): void {
        switch (event) {
            case 1: // Begin raining
                this._isRaining = true;
                this.emit('rain', true);
                this.emit('weatherChange', this.state);
                break;
            case 2: // End raining
                this._isRaining = false;
                this._rainLevel = 0;
                this._thunderLevel = 0;
                this.emit('rain', false);
                this.emit('weatherChange', 'clear');
                break;
            case 7: // Rain level change
                this._rainLevel = value;
                if (value > 0 && !this._isRaining) {
                    this._isRaining = true;
                    this.emit('rain', true);
                }
                this.emit('weatherChange', this.state);
                break;
            case 8: // Thunder level change
                const wasThundering = this._thunderLevel > 0;
                this._thunderLevel = value;
                if ((value > 0) !== wasThundering) {
                    this.emit('thundering', value > 0);
                    this.emit('weatherChange', this.state);
                }
                break;
        }
    }

    /** Clear weather state */
    clear(): void {
        this._isRaining = false;
        this._rainLevel = 0;
        this._thunderLevel = 0;
    }
}
