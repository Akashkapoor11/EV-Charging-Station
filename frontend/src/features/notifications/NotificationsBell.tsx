import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Badge, Box, Button, Chip, CircularProgress, Divider, IconButton, List, ListItemButton,
  ListItemText, Popover, Stack, Tab, Tabs, Tooltip, Typography,
} from '@mui/material';
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import BuildCircleRoundedIcon from '@mui/icons-material/BuildCircleRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import InfoRoundedIcon from '@mui/icons-material/InfoRounded';
import { useNavigate } from 'react-router-dom';
import { api } from '../../app/apiClient';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Map notification type prefix → icon, color, route hint */
function notifMeta(type: string, entityType: string | null): {
  icon: React.ReactNode; color: string; path: string | null;
} {
  const t = type.toUpperCase();
  if (t.includes('BOOKING')) return { icon: <CalendarMonthRoundedIcon sx={{ fontSize: 16 }} />, color: '#176B4F', path: '/app/bookings' };
  if (t.includes('SESSION') || t.includes('CHARGING')) return { icon: <BoltRoundedIcon sx={{ fontSize: 16 }} />, color: '#3977A8', path: '/app/sessions' };
  if (t.includes('FAULT') || t.includes('TICKET') || t.includes('MAINTENANCE')) return { icon: <BuildCircleRoundedIcon sx={{ fontSize: 16 }} />, color: '#B44D47', path: '/app/maintenance' };
  if (t.includes('INVOICE') || t.includes('PAYMENT')) return { icon: <ReceiptLongRoundedIcon sx={{ fontSize: 16 }} />, color: '#A66D18', path: '/app/sessions' };
  if (entityType === 'Booking') return { icon: <CalendarMonthRoundedIcon sx={{ fontSize: 16 }} />, color: '#176B4F', path: '/app/bookings' };
  if (entityType === 'ChargingSession') return { icon: <BoltRoundedIcon sx={{ fontSize: 16 }} />, color: '#3977A8', path: '/app/sessions' };
  if (entityType === 'MaintenanceTicket') return { icon: <BuildCircleRoundedIcon sx={{ fontSize: 16 }} />, color: '#B44D47', path: '/app/maintenance' };
  return { icon: <InfoRoundedIcon sx={{ fontSize: 16 }} />, color: '#829087', path: null };
}

function groupByDate(items: NotificationItem[]): Array<{ label: string; items: NotificationItem[] }> {
  const groups: Record<string, NotificationItem[]> = {};
  for (const item of items) {
    const d = new Date(item.createdAt);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    let label: string;
    if (d.toDateString() === today.toDateString()) label = 'Today';
    else if (d.toDateString() === yesterday.toDateString()) label = 'Yesterday';
    else label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    if (!groups[label]) groups[label] = [];
    groups[label].push(item);
  }
  return Object.entries(groups).map(([label, items]) => ({ label, items }));
}

export function NotificationsBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [filterTab, setFilterTab] = useState(0); // 0=All, 1=Unread
  const open = Boolean(anchor);

  const unread = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: async () => (await api.get<{ count: number }>('/notifications/unread-count')).data.count,
    refetchInterval: 25_000,
    staleTime: 10_000,
  });
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get<NotificationItem[]>('/notifications')).data,
    refetchInterval: 25_000,
    staleTime: 10_000,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });
  const markAllRead = useMutation({
    mutationFn: () => api.patch('/notifications/read-all'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

  const unreadCount = useMemo(
    () => unread.data ?? (notifications.data || []).filter((item) => !item.readAt).length,
    [unread.data, notifications.data]
  );

  const displayedItems = useMemo(() => {
    const all = notifications.data || [];
    return filterTab === 1 ? all.filter((n) => !n.readAt) : all;
  }, [notifications.data, filterTab]);

  const grouped = useMemo(() => groupByDate(displayedItems), [displayedItems]);

  function handleItemClick(item: NotificationItem) {
    if (!item.readAt) markRead.mutate(item.id);
    const { path } = notifMeta(item.type, item.entityType);
    if (path) {
      setAnchor(null);
      navigate(path);
    }
  }

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton aria-label="Open notifications" onClick={(event) => setAnchor(event.currentTarget)} sx={{ mr: 1 }}>
          <Badge badgeContent={unreadCount} color="error" max={99}>
            <NotificationsNoneRoundedIcon />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: { xs: 340, sm: 430 }, maxWidth: 'calc(100vw - 24px)', mt: 1, borderRadius: 3, overflow: 'hidden' } } }}
      >
        {/* Header */}
        <Box sx={{ px: 2.2, pt: 1.8, pb: 1 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography fontWeight={900}>Notifications</Typography>
              <Typography variant="caption" color="text.secondary">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </Typography>
            </Box>
            <Button
              size="small" startIcon={<DoneAllRoundedIcon />}
              disabled={!unreadCount || markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              Mark all read
            </Button>
          </Stack>
          <Tabs value={filterTab} onChange={(_, v) => setFilterTab(v)} sx={{ mt: .5, minHeight: 32 }}>
            <Tab
              label={<Stack direction="row" spacing={.6} alignItems="center">
                <span>All</span>
                <Chip label={(notifications.data || []).length} size="small" sx={{ height: 16, fontSize: 10, '.MuiChip-label': { px: .7 } }} />
              </Stack>}
              sx={{ minHeight: 32, py: 0, fontSize: 12 }}
            />
            <Tab
              label={<Stack direction="row" spacing={.6} alignItems="center">
                <span>Unread</span>
                {unreadCount > 0 && (
                  <Chip label={unreadCount} size="small" color="error" sx={{ height: 16, fontSize: 10, '.MuiChip-label': { px: .7 } }} />
                )}
              </Stack>}
              sx={{ minHeight: 32, py: 0, fontSize: 12 }}
            />
          </Tabs>
        </Box>
        <Divider />

        {notifications.isLoading ? (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
            <CircularProgress size={22} />
          </Box>
        ) : notifications.isError ? (
          <Box sx={{ p: 2 }}>
            <Typography color="error" variant="body2">Notifications could not be loaded.</Typography>
          </Box>
        ) : displayedItems.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <NotificationsNoneRoundedIcon color="disabled" sx={{ fontSize: 36 }} />
            <Typography fontWeight={800} sx={{ mt: 1 }}>
              {filterTab === 1 ? 'No unread notifications' : 'You\'re all caught up'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {filterTab === 1 ? 'Switch to All to see past notifications.' : 'New booking and operations events will appear here.'}
            </Typography>
          </Box>
        ) : (
          <List dense disablePadding sx={{ maxHeight: 440, overflowY: 'auto' }}>
            {grouped.map(({ label, items: groupItems }) => (
              <Box key={label}>
                <Box sx={{ px: 2.2, py: .8, bgcolor: '#F7FAF8', borderBottom: '1px solid #EEF2EF' }}>
                  <Typography variant="caption" fontWeight={900} color="text.secondary" sx={{ letterSpacing: '.06em' }}>
                    {label}
                  </Typography>
                </Box>
                {groupItems.map((item) => {
                  const { icon, color, path } = notifMeta(item.type, item.entityType);
                  return (
                    <ListItemButton
                      key={item.id}
                      onClick={() => handleItemClick(item)}
                      sx={{
                        alignItems: 'flex-start', px: 2.2, py: 1.4,
                        bgcolor: item.readAt ? 'transparent' : 'rgba(34,139,94,.055)',
                        '&:hover': { bgcolor: item.readAt ? 'rgba(0,0,0,.03)' : 'rgba(34,139,94,.085)' },
                      }}
                    >
                      {/* Type icon */}
                      <Box sx={{
                        width: 30, height: 30, borderRadius: 1.5, mr: 1.5, flexShrink: 0,
                        bgcolor: `${color}18`, color, display: 'grid', placeItems: 'center', mt: .3,
                      }}>
                        {icon}
                      </Box>
                      <ListItemText
                        primary={
                          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                            <Typography fontWeight={item.readAt ? 600 : 900} variant="body2" sx={{ lineHeight: 1.3 }}>
                              {item.title}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap', mt: .1 }}>
                              {new Date(item.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </Typography>
                          </Stack>
                        }
                        secondary={
                          <>
                            <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block', mt: .3 }}>
                              {item.message}
                            </Typography>
                            <Stack direction="row" alignItems="center" spacing={.8} sx={{ mt: .4 }}>
                              <Typography component="span" variant="caption" sx={{ color, fontWeight: 700, fontSize: 10 }}>
                                {item.type.replaceAll('_', ' ')}
                              </Typography>
                              {path && (
                                <Typography component="span" variant="caption" color="text.disabled" sx={{ fontSize: 10 }}>
                                  · tap to navigate →
                                </Typography>
                              )}
                              {!item.readAt && (
                                <Box sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: 'success.main', flexShrink: 0 }} />
                              )}
                            </Stack>
                          </>
                        }
                      />
                    </ListItemButton>
                  );
                })}
              </Box>
            ))}
          </List>
        )}

        {/* Footer */}
        {displayedItems.length > 0 && (
          <>
            <Divider />
            <Box sx={{ px: 2.2, py: 1.2, textAlign: 'center' }}>
              <Typography variant="caption" color="text.secondary">
                Showing {displayedItems.length} notification{displayedItems.length !== 1 ? 's' : ''}
              </Typography>
            </Box>
          </>
        )}
      </Popover>
    </>
  );
}
