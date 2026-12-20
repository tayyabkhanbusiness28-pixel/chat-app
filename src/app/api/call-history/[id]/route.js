import {
  handleDeleteCallRecord,
  handleGetCallRecord,
  handlePatchCallRecord,
} from '@/services/callHistoryHandlers';

export async function GET(request, context) {
  return handleGetCallRecord(request, context);
}

export async function PATCH(request, context) {
  return handlePatchCallRecord(request, context);
}

export async function DELETE(request, context) {
  return handleDeleteCallRecord(request, context);
}
