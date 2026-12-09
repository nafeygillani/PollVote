import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import RequireAuth from './components/RequireAuth.jsx';
import Home from './pages/Home.jsx';
import Polls from './pages/Polls.jsx';
import PollDetail from './pages/PollDetail.jsx';
import PollResults from './pages/PollResults.jsx';
import CreatePoll from './pages/CreatePoll.jsx';
import EditPoll from './pages/EditPoll.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import NotFound from './pages/NotFound.jsx';

const organizer = (page) => <RequireAuth organizerOnly>{page}</RequireAuth>;

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="polls" element={<Polls />} />
        <Route path="polls/new" element={organizer(<CreatePoll />)} />
        <Route path="polls/:id" element={<PollDetail />} />
        <Route path="polls/:id/edit" element={organizer(<EditPoll />)} />
        <Route path="polls/:id/results" element={<PollResults />} />
        <Route path="dashboard" element={organizer(<Dashboard />)} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
