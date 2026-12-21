const paths = {
  store:'M3 10v11h18V10M2 10l2-7h16l2 7q-2 4-5 0-2 4-5 0-2 4-5 0-3 4-5 0M9 21v-6h6v6',
  dashboard:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  products:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  sales:'M3 3v18h18M7 15l5-6 4 3 5-7',
  orders:'M4 7h16l1 14H3zM8 9V6a4 4 0 0 1 8 0v3',
  stock:'M12 3L2 21h20zM12 10v4m0 3v.2',
  edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
  plus:'M5 12h14M12 5v14',
}
export default function Icon({name}) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24"
    stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" fill="none">
    <path d={paths[name]}/>
  </svg>
}
