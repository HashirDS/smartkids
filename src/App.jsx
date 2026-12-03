import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import React, { Suspense } from 'react';
import { lazyPage } from './lazyPage.js';
import PageLoading from './components/PageLoading.jsx';

// Your existing components
import Homepage from './components/Homepage.jsx';
import WhatsAppButton from './components/WhatsAppButton.jsx';
import CookieBanner from './components/CookieBanner.jsx';

// Every page except the landing page loads on demand, so the home page stays small
// and three.js / the 3D classroom are only downloaded on the pages that use them.
const LoginSignup = lazyPage(() => import('./components/LoginSignup.jsx'));
const ChildDashboard = lazyPage(() => import('./components/ChildDashboard.jsx'));
const TeacherDashboard = lazyPage(() => import('./components/TeacherDashboard.jsx'));
const GeneralCharacter = lazyPage(() => import('./components/GeneralCharacter.jsx'));
const TeachingInterface = lazyPage(() => import('./components/TeachingInterface.jsx'));
const VoiceEnabledWrapper = lazyPage(() => import('./components/voice/VoiceEnabledWrapper.jsx'));
const PoemsLesson = lazyPage(() => import('./components/PoemsLesson.jsx'));
const DrawingBoard = lazyPage(() => import('./components/DrawingBoard.jsx'));
const AbcLesson = lazyPage(() => import('./components/AbcLesson.jsx'));
const ShapesLesson = lazyPage(() => import('./components/ShapesLesson.jsx'));
const NumLesson = lazyPage(() => import('./components/NumLesson.jsx'));
const ColorsLesson = lazyPage(() => import('./components/ColorsLesson.jsx'));
const FlagsLesson = lazyPage(() => import('./components/FlagsLesson.jsx'));
const UrduLesson = lazyPage(() => import('./components/lessons/UrduLesson.jsx'));
const ArabicLesson = lazyPage(() => import('./components/lessons/ArabicLesson.jsx'));
const TopicLesson = lazyPage(() => import('./components/lessons/TopicLesson.jsx'));
const AdminDashboard = lazyPage(() => import('./components/AdminDashboard.jsx'));
const MyProgress = lazyPage(() => import('./components/MyProgress.jsx'));
const TeachPage = lazyPage(() => import('./components/TeachPage.jsx'));
const ClassroomDemo = lazyPage(() => import('./components/ClassroomDemo.jsx'));
const PrivacyPolicy = lazyPage(() => import('./components/legal/PrivacyPolicy.jsx'));
const TermsOfService = lazyPage(() => import('./components/legal/TermsOfService.jsx'));
const CookiePolicy = lazyPage(() => import('./components/legal/CookiePolicy.jsx'));
const ChildSafety = lazyPage(() => import('./components/legal/ChildSafety.jsx'));
const AdminSchools = lazyPage(() => import('./components/school/AdminSchools.jsx'));
const SchoolPage = lazyPage(() => import('./components/school/SchoolPage.jsx'));
const JoinPage = lazyPage(() => import('./components/parent/JoinPage.jsx'));
const ParentDashboard = lazyPage(() => import('./components/parent/ParentDashboard.jsx'));
const AdminFamilies = lazyPage(() => import('./components/parent/AdminFamilies.jsx'));
// Labs (ported from the AI & Robotics 360 site); each loads only when opened.
const Labs = lazyPage(() => import('./components/labs/Labs.jsx'));
const RoboticsLabPage = lazyPage(() => import('./components/labs/Labs.jsx').then((m) => ({ default: m.RoboticsLabPage })));
const RobotArena = lazyPage(() => import('./components/labs/RobotArena.jsx'));
const AILabPage = lazyPage(() => import('./components/labs/Labs.jsx').then((m) => ({ default: m.AILabPage })));
const Experience = lazyPage(() => import('./components/Experience.jsx').then((m) => ({ default: m.Experience })));

function ProtectedRoute({ children, allow }) {
  const isLoggedIn = localStorage.getItem("user");
  const userType = localStorage.getItem("user_type");
  if (!isLoggedIn || !allow.includes(userType)) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function App() {
  return (
    <Router>
      {/* WhatsApp button (landing page only) and cookie notice (public pages only) */}
      <WhatsAppButton />
      <CookieBanner />

      <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* Homepage & Auth */}
        <Route path="/" element={<Homepage />} />
        <Route path="/login" element={<LoginSignup />} />
        {/* Free 3D classroom demo (no login needed) */}
        <Route path="/try-classroom" element={<ClassroomDemo />} />
        {/* Textbook QR link (/teach?slo=...) and "scan a page"; open to visitors, photo upload needs a login */}
        <Route path="/teach" element={<TeachPage />} />
        {/* Legal pages */}
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/cookies" element={<CookiePolicy />} />
        <Route path="/child-safety" element={<ChildSafety />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/parent" element={<ProtectedRoute allow={["parent"]}><ParentDashboard /></ProtectedRoute>} />

        {/* Dashboards */}
        <Route
          path="/child-dashboard"
          element={
            <ProtectedRoute allow={["child", "teacher", "principal", "admin"]}>
              <VoiceEnabledWrapper>
                <ChildDashboard />
              </VoiceEnabledWrapper>
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-progress"
          element={
            <ProtectedRoute allow={["child", "teacher", "principal", "admin"]}>
              <MyProgress />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher-dashboard"
          element={
            <ProtectedRoute allow={["teacher", "principal", "admin"]}>
              <TeacherDashboard />
            </ProtectedRoute>
          }
        />

        {/* Characters & Teaching */}
        <Route
          path="/general-character"
          element={
            <ProtectedRoute allow={["child", "teacher", "principal", "admin"]}>
              <VoiceEnabledWrapper>
                <GeneralCharacter />
              </VoiceEnabledWrapper>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teaching"
          element={
            <ProtectedRoute allow={["child", "teacher", "principal", "admin"]}>
              <VoiceEnabledWrapper>
                <TeachingInterface />
              </VoiceEnabledWrapper>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin-dashboard"
          element={
            <ProtectedRoute allow={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* AI Teacher */}
        <Route
          path="/ai-teacher"
          element={
            <ProtectedRoute allow={["child", "teacher", "principal", "admin"]}>
              <Experience />
            </ProtectedRoute>
          }
        />

        {/* Learning Pages */}
        <Route path="/drawing-board" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><DrawingBoard /></ProtectedRoute>} />
        <Route path="/poems-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><PoemsLesson /></ProtectedRoute>} />
        <Route path="/abc-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><AbcLesson /></ProtectedRoute>} />
        <Route path="/shapes-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><ShapesLesson /></ProtectedRoute>} />
        <Route path="/num-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><NumLesson /></ProtectedRoute>} />
        <Route path="/colors-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><ColorsLesson /></ProtectedRoute>} />
        <Route path="/flags-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><FlagsLesson /></ProtectedRoute>} />
        <Route path="/urdu-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><UrduLesson /></ProtectedRoute>} />
        <Route path="/arabic-lesson" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><ArabicLesson /></ProtectedRoute>} />
        {['islamic', 'science', 'animals'].map((lesson) => (
          <Route key={lesson} path={`/${lesson}-lesson`} element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><TopicLesson lesson={lesson} /></ProtectedRoute>} />
        ))}

        {/* Labs */}
        <Route path="/labs" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><Labs /></ProtectedRoute>} />
        <Route path="/labs/robotics" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><RoboticsLabPage /></ProtectedRoute>} />
        <Route path="/labs/arena" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><RobotArena /></ProtectedRoute>} />
        <Route path="/labs/ai" element={<ProtectedRoute allow={["child", "teacher", "principal", "admin"]}><AILabPage /></ProtectedRoute>} />

        {/* Schools */}
        <Route path="/admin/schools" element={<ProtectedRoute allow={["admin"]}><AdminSchools /></ProtectedRoute>} />
        <Route path="/admin/families" element={<ProtectedRoute allow={["admin"]}><AdminFamilies /></ProtectedRoute>} />
        <Route path="/school" element={<ProtectedRoute allow={["principal"]}><SchoolPage /></ProtectedRoute>} />
        <Route path="/school/:schoolId" element={<ProtectedRoute allow={["admin"]}><SchoolPage /></ProtectedRoute>} />

        {/* Unknown addresses go back to the landing page instead of a blank screen */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </Router>
  );
}

export default App;