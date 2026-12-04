import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp, type AppNotification } from '../../context/AppContext';
import { Badge } from '../../components/ui/Badge';
import { ArrowLeft, BellOff, CheckCircle2, Clock, Info, ShieldAlert, Trash2 } from 'lucide-react';
import { useConfirm } from '../../components/ui/ConfirmDialog';

interface SwipeableNotifProps {
  notif: AppNotification;
  isOpen: boolean;
  onSwipeOpen: (id: string | null) => void;
  onDelete: (id: string) => void;
  onTap: (notif: AppNotification) => void;
  icon: React.ReactNode;
}

const SwipeableNotificationCard: React.FC<SwipeableNotifProps> = ({
  notif,
  isOpen,
  onSwipeOpen,
  onDelete,
  onTap,
  icon
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [removing, setRemoving] = useState(false);

  const dragStartRef = useRef<{
    x: number;
    y: number;
    baseOffset: number;
    locked: 'h' | 'v' | null;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isOpen && !dragging && !removing && offsetX !== 0) {
      setOffsetX(0);
    }
  }, [isOpen, dragging, removing, offsetX]);

  const handleStart = (clientX: number, clientY: number) => {
    if (removing) return;
    dragStartRef.current = {
      x: clientX,
      y: clientY,
      baseOffset: offsetX,
      locked: null,
      moved: false
    };
  };

  const handleMove = (clientX: number, clientY: number) => {
    const start = dragStartRef.current;
    if (!start || removing) return;
    const dx = clientX - start.x;
    const dy = clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      start.locked = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
    }
    if (start.locked === 'v') return;

    start.moved = true;
    setDragging(true);
    const next = Math.max(-240, Math.min(240, start.baseOffset + dx));
    setOffsetX(next);
  };

  const triggerRemove = (direction: -1 | 1) => {
    setRemoving(true);
    setDragging(false);
    setOffsetX(direction * 420);
    setTimeout(() => {
      onDelete(notif.id);
    }, 180);
  };

  const handleEnd = () => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    setDragging(false);
    if (!start || start.locked !== 'h') return;

    if (Math.abs(offsetX) >= 145) {
      triggerRemove(offsetX >= 0 ? 1 : -1);
      return;
    }

    if (offsetX <= -55) {
      setOffsetX(-96);
      onSwipeOpen(notif.id);
    } else if (offsetX >= 55) {
      setOffsetX(96);
      onSwipeOpen(notif.id);
    } else {
      setOffsetX(0);
      if (isOpen) onSwipeOpen(null);
    }
  };

  const accentBorder =
    notif.type === 'success'
      ? 'border-l-emerald-500'
      : notif.type === 'warning'
        ? 'border-l-orange-500'
        : 'border-l-blue-500';

  const revealSide: 'left' | 'right' | 'both' =
    offsetX > 0 ? 'left' : offsetX < 0 ? 'right' : 'both';

  return (
    <div
      className={`relative rounded-2xl overflow-hidden select-none transition-all duration-200 ${
        removing ? 'opacity-0 max-h-0 my-0' : 'opacity-100'
      }`}
      style={{ touchAction: 'pan-y' }}
    >
      {/* Red Swipe-to-Delete Backdrop Layer (visible on BOTH left and right slides) */}
      <div
        className={`absolute inset-0 flex items-center justify-between bg-gradient-to-r from-red-600 via-red-500 to-red-600 text-white rounded-2xl transition-opacity duration-150 ${
          Math.abs(offsetX) > 4 ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerRemove(1);
          }}
          className={`h-full px-5 flex items-center gap-1.5 font-black text-xs tracking-wide bg-transparent border-none text-white cursor-pointer transition-opacity ${
            revealSide === 'left' || revealSide === 'both' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <Trash2 size={16} />
          <span>Delete</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerRemove(-1);
          }}
          className={`h-full px-5 flex items-center gap-1.5 font-black text-xs tracking-wide bg-transparent border-none text-white cursor-pointer transition-opacity ${
            revealSide === 'right' || revealSide === 'both' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <span>Delete</span>
          <Trash2 size={16} />
        </button>
      </div>

      {/* Foreground Notification Card */}
      <div
        onTouchStart={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          const t = e.touches[0];
          if (t) handleStart(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          if (t) handleMove(t.clientX, t.clientY);
        }}
        onTouchEnd={handleEnd}
        onTouchCancel={handleEnd}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          handleStart(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => {
          if (e.buttons !== 1) return;
          handleMove(e.clientX, e.clientY);
        }}
        onMouseUp={handleEnd}
        onMouseLeave={() => {
          if (dragStartRef.current) handleEnd();
        }}
        onClick={() => {
          if (Math.abs(offsetX) > 6) {
            setOffsetX(0);
            onSwipeOpen(null);
            return;
          }
          onTap(notif);
        }}
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: dragging ? 'none' : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className={`relative z-10 p-3.5 rounded-2xl border border-slate-100 shadow-xs flex gap-3 items-start border-l-4 cursor-pointer ${accentBorder} ${
          !notif.read ? 'bg-white font-semibold' : 'bg-white'
        }`}
      >
        {icon}
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-center gap-2">
            <span className="text-xs font-bold text-slate-800 truncate">{notif.title}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[9px] text-slate-400 font-semibold flex items-center gap-0.5">
                <Clock size={9} /> {notif.timestamp}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerRemove(-1);
                }}
                title="Delete notification"
                className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer bg-transparent border-none"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed mt-1">
            {notif.message}
          </p>
          {!notif.read && (
            <Badge variant="blue" className="mt-1.5 py-0 px-1.5 text-[7px] leading-none rounded-md">
              NEW
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
};

export const Notifications: React.FC = () => {
  const { notifications, deleteNotification, clearNotifications, markNotificationsAsRead } = useApp();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);

  // Mark notifications as read when opening this screen
  useEffect(() => {
    markNotificationsAsRead();
  }, []);

  const getNotifIcon = (type: 'success' | 'info' | 'warning') => {
    switch (type) {
      case 'success':
        return (
          <div className="bg-emerald-50 text-emerald-600 p-2 rounded-xl shrink-0">
            <CheckCircle2 size={16} />
          </div>
        );
      case 'warning':
        return (
          <div className="bg-orange-50 text-orange-600 p-2 rounded-xl shrink-0 animate-bounce">
            <ShieldAlert size={16} />
          </div>
        );
      default:
        return (
          <div className="bg-blue-50 text-blue-600 p-2 rounded-xl shrink-0">
            <Info size={16} />
          </div>
        );
    }
  };

  return (
    <div className="pb-24 bg-slate-50 min-h-screen md:min-h-0 md:bg-transparent md:pb-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="sticky top-0 bg-white/95 backdrop-blur-md px-4 pt-3.5 pb-3 border-b border-slate-100 z-30 flex items-center justify-between md:px-5 md:pt-4 md:rounded-2xl md:mb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="p-2.5 rounded-xl hover:bg-slate-200 text-slate-600 transition-colors bg-white shadow-xs cursor-pointer border-none"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <h2 className="text-base font-black text-slate-800 tracking-tight font-heading">Notifications &amp; Updates</h2>
            <p className="text-[10px] text-slate-400 font-bold hidden md:block">
              Real-time alerts on your OPD tokens, wait times &amp; doctor updates
            </p>
          </div>
        </div>

        {notifications.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              const ok = await confirm({
                title: 'Clear All Notifications?',
                message: 'Are you sure you want to permanently clear all notifications and updates?',
                confirmText: 'Clear All',
                cancelText: 'Cancel',
                variant: 'danger'
              });
              if (ok) {
                setOpenSwipeId(null);
                clearNotifications();
              }
            }}
            className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-black cursor-pointer border border-red-200/70 transition-colors"
          >
            Clear All
          </button>
        )}
      </div>

      <div className="px-4 sm:px-5 mt-3.5 space-y-3">
        {notifications.length > 0 && (
          <p className="text-[10px] text-slate-400 font-bold text-center sm:text-left">
            Tip: Touch and slide any alert left or right to delete it.
          </p>
        )}

        {notifications.length > 0 ? (
          <div className="space-y-3">
            {notifications.map((notif) => (
              <SwipeableNotificationCard
                key={notif.id}
                notif={notif}
                isOpen={openSwipeId === notif.id}
                onSwipeOpen={setOpenSwipeId}
                onDelete={(id) => {
                  if (openSwipeId === id) setOpenSwipeId(null);
                  deleteNotification(id);
                }}
                onTap={(n) => {
                  if (
                    (n.message.includes('Token #') || n.title.includes('Token #') || n.title.includes('Booking Confirmed')) &&
                    (n.message.includes('ACTIVE') || n.message.includes('confirmed') || n.title.includes('Called'))
                  ) {
                    navigate('/bookings');
                  }
                }}
                icon={getNotifIcon(notif.type)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-white rounded-3xl border border-slate-100 shadow-inner flex flex-col items-center p-6">
            <BellOff size={36} className="text-slate-300 mb-2.5" />
            <p className="text-xs font-bold text-slate-400 font-heading">All caught up!</p>
            <p className="text-[10px] text-slate-400 mt-1 max-w-[220px]">
              You don&apos;t have any unread booking or queue alerts right now.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
