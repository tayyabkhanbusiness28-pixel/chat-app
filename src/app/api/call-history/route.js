import {
  handleClearCallHistory,
  handleCreateCallHistory,
  handleListCallHistory,
} from '@/services/callHistoryHandlers';

export async function GET(request) {
  return handleListCallHistory(request);
}

export async function POST(request) {
  return handleCreateCallHistory(request);
}

export async function DELETE(request) {
  return handleClearCallHistory(request);
}
