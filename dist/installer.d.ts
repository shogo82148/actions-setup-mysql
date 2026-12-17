export interface MySQL {
    distribution: string;
    version: string;
    toolPath: string;
}
export declare function matchVersion(available: string, requested: string): boolean;
export declare function findCachedTool(toolName: string, version: string, arch?: string): string;
export declare function getMySQL(distribution: string, version: string, githubToken: string): Promise<MySQL>;
