export const STATUSES = [
  {
    id: 'single',
    label: 'Độc thân',
    emoji: '🌿',
    desc: 'Đang vui với thế giới của riêng mình',
  },
  {
    id: 'searching',
    label: 'Đang tìm hiểu',
    emoji: '✨',
    desc: 'Có một người khiến bạn để tâm',
  },
  {
    id: 'undefined',
    label: 'Chưa xác định',
    emoji: '🌙',
    desc: 'Mập mờ cũng là một kiểu rung động',
  },
  {
    id: 'partner',
    label: 'Người yêu',
    emoji: '💗',
    desc: 'Đang yêu và được yêu',
  },
];

export const statusOf = (id) => STATUSES.find((item) => item.id === id) || STATUSES[1];

export const isCouple = (status) => status === 'partner';
