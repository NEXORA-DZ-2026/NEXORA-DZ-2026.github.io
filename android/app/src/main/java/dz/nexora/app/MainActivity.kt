package dz.nexora.app

import com.google.androidbrowserhelper.trusted.LauncherActivity

/**
 * NEXORA Android entry point.
 *
 * Android Browser Helper launches a Trusted Web Activity after the
 * Digital Asset Links relationship is verified. Until then it falls
 * back to a Custom Tab.
 */
class MainActivity : LauncherActivity()
