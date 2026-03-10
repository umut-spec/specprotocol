/**
 * Scoreboard Manager
 * 
 * Tracks scoreboard objectives, scores, teams, and display slots.
 */

import { TypedEventEmitter } from './utils/events.js';

export interface ScoreboardObjective {
    name: string;
    displayName: string;
    renderType: number; // 0 = integer, 1 = hearts
}

export interface ScoreboardScore {
    entityName: string;
    objectiveName: string;
    value: number;
    displayName?: string;
    numberFormat?: number;
}

export interface ScoreboardTeam {
    name: string;
    displayName: string;
    prefix: string;
    suffix: string;
    friendlyFire: boolean;
    nameTagVisibility: string;
    collisionRule: string;
    color: number;
    members: Set<string>;
}

export interface ScoreboardEvents {
    'objectiveAdd': (objective: ScoreboardObjective) => void;
    'objectiveRemove': (name: string) => void;
    'scoreSet': (score: ScoreboardScore) => void;
    'scoreRemove': (entityName: string, objectiveName: string) => void;
    'teamAdd': (team: ScoreboardTeam) => void;
    'teamRemove': (name: string) => void;
    'teamUpdate': (team: ScoreboardTeam) => void;
}

export class Scoreboard extends TypedEventEmitter<ScoreboardEvents> {
    private objectives = new Map<string, ScoreboardObjective>();
    private scores = new Map<string, ScoreboardScore[]>();
    private teams = new Map<string, ScoreboardTeam>();
    private displaySlots = new Map<number, string>(); // slot → objective name

    constructor() {
        super();
    }

    // ─── Objectives ─────────────────────────

    addObjective(name: string, displayName: string, renderType: number = 0): void {
        const obj: ScoreboardObjective = { name, displayName, renderType };
        this.objectives.set(name, obj);
        this.emit('objectiveAdd', obj);
    }

    removeObjective(name: string): void {
        this.objectives.delete(name);
        // Remove all scores for this objective
        for (const [entity, entityScores] of this.scores) {
            const filtered = entityScores.filter(s => s.objectiveName !== name);
            if (filtered.length === 0) this.scores.delete(entity);
            else this.scores.set(entity, filtered);
        }
        this.emit('objectiveRemove', name);
    }

    getObjective(name: string): ScoreboardObjective | undefined {
        return this.objectives.get(name);
    }

    getAllObjectives(): ScoreboardObjective[] {
        return Array.from(this.objectives.values());
    }

    // ─── Display Slots ──────────────────────

    setDisplaySlot(slot: number, objectiveName: string): void {
        this.displaySlots.set(slot, objectiveName);
    }

    getDisplaySlot(slot: number): string | undefined {
        return this.displaySlots.get(slot);
    }

    /** Get sidebar objective (slot 1) */
    get sidebar(): ScoreboardObjective | undefined {
        const name = this.displaySlots.get(1);
        return name ? this.objectives.get(name) : undefined;
    }

    // ─── Scores ─────────────────────────────

    setScore(entityName: string, objectiveName: string, value: number, displayName?: string): void {
        const score: ScoreboardScore = { entityName, objectiveName, value, displayName };
        let entityScores = this.scores.get(entityName);
        if (!entityScores) {
            entityScores = [];
            this.scores.set(entityName, entityScores);
        }
        const idx = entityScores.findIndex(s => s.objectiveName === objectiveName);
        if (idx >= 0) entityScores[idx] = score;
        else entityScores.push(score);
        this.emit('scoreSet', score);
    }

    removeScore(entityName: string, objectiveName: string): void {
        const entityScores = this.scores.get(entityName);
        if (entityScores) {
            const idx = entityScores.findIndex(s => s.objectiveName === objectiveName);
            if (idx >= 0) entityScores.splice(idx, 1);
            if (entityScores.length === 0) this.scores.delete(entityName);
        }
        this.emit('scoreRemove', entityName, objectiveName);
    }

    getScores(objectiveName: string): ScoreboardScore[] {
        const result: ScoreboardScore[] = [];
        for (const scores of this.scores.values()) {
            for (const score of scores) {
                if (score.objectiveName === objectiveName) result.push(score);
            }
        }
        return result.sort((a, b) => b.value - a.value);
    }

    getScore(entityName: string, objectiveName: string): number | undefined {
        const scores = this.scores.get(entityName);
        return scores?.find(s => s.objectiveName === objectiveName)?.value;
    }

    // ─── Teams ──────────────────────────────

    addTeam(name: string, displayName: string = name): ScoreboardTeam {
        const team: ScoreboardTeam = {
            name,
            displayName,
            prefix: '',
            suffix: '',
            friendlyFire: true,
            nameTagVisibility: 'always',
            collisionRule: 'always',
            color: 15, // white
            members: new Set(),
        };
        this.teams.set(name, team);
        this.emit('teamAdd', team);
        return team;
    }

    removeTeam(name: string): void {
        this.teams.delete(name);
        this.emit('teamRemove', name);
    }

    getTeam(name: string): ScoreboardTeam | undefined {
        return this.teams.get(name);
    }

    getTeamByMember(memberName: string): ScoreboardTeam | undefined {
        for (const team of this.teams.values()) {
            if (team.members.has(memberName)) return team;
        }
        return undefined;
    }

    getAllTeams(): ScoreboardTeam[] {
        return Array.from(this.teams.values());
    }

    addTeamMembers(teamName: string, members: string[]): void {
        const team = this.teams.get(teamName);
        if (!team) return;
        for (const m of members) team.members.add(m);
        this.emit('teamUpdate', team);
    }

    removeTeamMembers(teamName: string, members: string[]): void {
        const team = this.teams.get(teamName);
        if (!team) return;
        for (const m of members) team.members.delete(m);
        this.emit('teamUpdate', team);
    }

    // ─── Clear ──────────────────────────────

    clear(): void {
        this.objectives.clear();
        this.scores.clear();
        this.teams.clear();
        this.displaySlots.clear();
    }
}
