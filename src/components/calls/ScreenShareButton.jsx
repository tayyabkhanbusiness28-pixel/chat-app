'use client';

import { MonitorUp, MonitorOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ScreenShareButton({ active = false, onToggle, disabled = false }) {
  return (
    <Button
      variant={active ? 'default' : 'secondary'}
      size="lg"
      disabled={disabled}
      onClick={onToggle}
      title={active ? 'Stop Screen Sharing' : 'Share Screen, Window, or Tab'}
      className="h-12 w-12 rounded-full p-0"
    >
      {active ? <MonitorOff className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
    </Button>
  );
}
