const paths = {
  home: 'M3 11.5 12 4l9 7.5M5.5 9.8V20h13V9.8M10 20v-5.5h4V20',
  lessons: 'M12 6.5C10 5 7 4.5 3.5 5v13.5C7 18 10 18.500 12 20c2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500Zm0 0V20',
  exams: 'M9 4h6v3H9zM9 5.500H5.500V20h13V5.500H15M8.500 13.500l2.500 2.500 4.500-5',
  contact: 'M4 5.500h16v11H9l-5 4zM8 10h8M8 13h5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M10 6l6 6-6 6M16 12H4M20 4v16',
};

export default function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
