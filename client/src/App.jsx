import { Route, Routes } from 'react-router';
import Layout from './components/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import StudyPage from './pages/StudyPage.jsx';
import PetPage from './pages/PetPage.jsx';
import GardenPage from './pages/GardenPage.jsx';

// Các đợt sau thêm: /login, /register, /goals, /shop, /stats
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="study" element={<StudyPage />} />
        <Route path="pet" element={<PetPage />} />
        <Route path="garden" element={<GardenPage />} />
      </Route>
    </Routes>
  );
}
