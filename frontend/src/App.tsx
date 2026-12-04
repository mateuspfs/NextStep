import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { UserProvider } from './contexts/UserContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import Login from './pages/Login'
import AdminLogin from './pages/AdminLogin'
import Dashboard from './pages/Dashboard'
import KnowledgeBase from './pages/KnowledgeBase'
import Forum from './pages/Forum'
import Processes from './pages/Processes'
import Training from './pages/Training'
import SubmitCaseStudy from './pages/SubmitCaseStudy'
import Profile from './pages/Profile'
import NexP from './pages/NexP'
import Ranking from './pages/Ranking'
import AdminPanel from './pages/AdminPanel'
import UsersManagement from './pages/admin/UsersManagement'
import ApprovalsManagement from './pages/admin/ApprovalsManagement'
import CategoriesManagement from './pages/admin/CategoriesManagement'
import BadgesManagement from './pages/admin/BadgesManagement'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <UserProvider>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/admin/login" element={<AdminLogin />} />

            {/* Protected routes */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="knowledge" element={<KnowledgeBase />} />
              <Route path="forum" element={<Forum />} />
              <Route path="processes" element={<Processes />} />
              <Route path="training" element={<Training />} />
              <Route path="nexp" element={<NexP />} />
              <Route path="ranking" element={<Ranking />} />
              <Route path="badges" element={<BadgesManagement />} />
              <Route path="submit-case" element={<SubmitCaseStudy />} />
              <Route path="profile" element={<Profile />} />
              
              {/* Admin routes */}
              <Route path="admin" element={<ProtectedRoute requireAdmin><AdminPanel /></ProtectedRoute>} />
              <Route path="admin/users" element={<ProtectedRoute requireAdmin><UsersManagement /></ProtectedRoute>} />
              <Route path="admin/approvals" element={<ProtectedRoute requireAdmin><ApprovalsManagement /></ProtectedRoute>} />
              <Route path="admin/courses" element={<Navigate to="/training" replace />} />
              <Route path="admin/nexp" element={<ProtectedRoute requireAdmin><NexP /></ProtectedRoute>} />
              <Route path="admin/badges" element={<ProtectedRoute requireAdmin><BadgesManagement /></ProtectedRoute>} />
              <Route path="admin/categories" element={<ProtectedRoute requireAdmin><CategoriesManagement /></ProtectedRoute>} />
            </Route>
          </Routes>
        </UserProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
