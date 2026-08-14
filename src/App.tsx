import { Navigate, Route, Routes } from 'react-router-dom'
import { IconAlertTriangle, IconLoader2 } from '@tabler/icons-react'
import { PhoneFrame } from '@/components/PhoneFrame'
import { useAuth } from '@/auth/AuthProvider'
import { SignIn } from '@/auth/SignIn'
import { WeekProvider } from '@/data/WeekContext'
import { supabaseConfigError } from '@/lib/supabase'
import { RecipesScreen } from '@/screens/RecipesScreen'
import { RecipeDetailScreen } from '@/screens/RecipeDetailScreen'
import { RecipeEditorScreen } from '@/screens/RecipeEditorScreen'
import { WeekScreen } from '@/screens/WeekScreen'
import { GroceriesScreen } from '@/screens/GroceriesScreen'
import { PantryScreen } from '@/screens/PantryScreen'

export default function App() {
  const { user, loading } = useAuth()

  if (supabaseConfigError) {
    return (
      <PhoneFrame showTabs={false}>
        <div className="signin">
          <div className="signin__mark" style={{ background: 'var(--amber-soft)', color: 'var(--amber-deep)' }}>
            <IconAlertTriangle size={26} stroke={1.7} />
          </div>
          <p className="serif signin__title">Not connected yet</p>
          <p className="signin__sub" style={{ lineHeight: 1.6 }}>{supabaseConfigError}</p>
        </div>
      </PhoneFrame>
    )
  }

  if (loading) {
    return (
      <PhoneFrame showTabs={false}>
        <div className="center-fill">
          <IconLoader2 size={18} className="spin" /> Opening the kitchen…
        </div>
      </PhoneFrame>
    )
  }

  if (!user) {
    return (
      <PhoneFrame showTabs={false}>
        <SignIn />
      </PhoneFrame>
    )
  }

  return (
    <WeekProvider>
      <PhoneFrame>
        <Routes>
          <Route path="/" element={<RecipesScreen />} />
          <Route path="/recipes/new" element={<RecipeEditorScreen />} />
          <Route path="/recipes/:id" element={<RecipeDetailScreen />} />
          <Route path="/recipes/:id/edit" element={<RecipeEditorScreen />} />
          <Route path="/week" element={<WeekScreen />} />
          <Route path="/groceries" element={<GroceriesScreen />} />
          <Route path="/pantry" element={<PantryScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </PhoneFrame>
    </WeekProvider>
  )
}
