export type MonitoringTestId =
  | 'teste-01'
  | 'teste-02'
  | 'teste-03'
  | 'teste-04'
  | 'teste-05'
  | 'teste-06'
  | 'teste-07'
  | 'teste-08'
  | 'teste-09'
  | 'teste-10'
  | 'teste-11'
  | 'teste-12'
  | 'teste-13'
  | 'teste-14'
  | 'teste-15'
  | 'teste-16'
  | 'teste-16-1'
  | 'teste-17'
  | 'teste-18';

export interface MonitoringTestDefinition {
  id: MonitoringTestId;
  code: string;
  title: string;
  fullTitle: string;
  description: string;
  configured: boolean;
  requiredSheets: string[];
  requiredColumnsBySheet: Record<string, string[]>;
  rulesSummary?: string;
}

export interface MonitoringTableColumn {
  key: string;
  label: string;
}

export interface MonitoringTestResult {
  testId: MonitoringTestId;
  executedAt: string;
  fileName: string;
  configured: boolean;
  text: string;
  findingsCount: number;
  totalAnalyzed?: number;
  columns: MonitoringTableColumn[];
  rows: Array<Record<string, string | number>>;
}
